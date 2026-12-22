#!/usr/bin/env bash
set -euo pipefail

image=$1
parent=$(mktemp -d)
container=''
cleanup() {
  if [[ -n $container ]]; then docker rm -f "$container" >/dev/null 2>&1 || true; fi
  rm -rf -- "$parent"
}
trap cleanup EXIT
directory="$parent/appview"
mail_directory="$parent/mail"
config="$parent/.env"
mkdir "$directory" "$mail_directory"
chmod 0777 "$directory" "$mail_directory"
cat > "$config" <<'EOF'
PDS_URL=https://pds.example.org
PDS_DID=did:plc:ewvi7nxzyoun6zhxrhs64oiz
PDS_APP_PASSWORD=smoke-password
LEXICON_NAMESPACE=org.openonlineforums
MAIL_FROM='Open Online Forums <updates@forums.example.org>'
MAIL_REPLY_TO=updates@forums.example.org
MAIL_POSTAL_ADDRESS='Smoke test address'
LETTERMINT_TOKEN=smoke-token
LETTERMINT_BROADCAST_ROUTE=smoke-digests
LETTERMINT_TRANSACTIONAL_ROUTE=smoke-rejoins
LETTERMINT_WEBHOOK_SECRET=smoke-secret
EOF
chmod 0444 "$config"

docker run --rm --read-only --user 1000:1000 --mount "type=bind,src=$directory,dst=/appview" \
  --entrypoint node "$image" --input-type=module -e '
    import { openAppView } from "/app/src/adapters/persistence/atproto/app_view.ts";
    const view = openAppView("/appview/smoke.sqlite", "did:plc:ewvi7nxzyoun6zhxrhs64oiz", "org.openonlineforums.forum", "org.openonlineforums.talk");
    view.replace({ cid: "test-commit", forums: [{ id: "forum1", slug: "saved-forum", name: "Saved forum", createdBy: { did: "did:web:alice.example.org", handle: "alice.example.org" } }], talks: [] });
    if (!view.ready()) process.exitCode = 1;
    view.close();
  '
container=$(docker run -d --network none --read-only --user 1000:1000 \
  --mount "type=bind,src=$directory,dst=/appview" \
  --mount "type=bind,src=$mail_directory,dst=/mail" \
  --mount "type=bind,src=$config,dst=/run/secrets/forum_config,readonly" \
  -e ORIGIN=https://forums.example.org -e HOST=127.0.0.1 -e APPVIEW_PATH=/appview/smoke.sqlite \
  -e MAIL_DATABASE_FILE=/mail/smoke.sqlite "$image" node --env-file=/run/secrets/forum_config production/main.ts)
if ! docker exec "$container" node --input-type=module -e '
  import assert from "node:assert/strict";
  import { get } from "node:http";
  const deadline = Date.now() + 15000;
  while (true) {
    try {
      const { status, body } = await new Promise((resolve, reject) => {
        get("http://127.0.0.1:3000/api/forums", { headers: { Host: "forums.example.org" } }, response => {
          let body = "";
          response.setEncoding("utf8");
          response.on("data", chunk => { body += chunk; });
          response.on("end", () => resolve({ status: response.statusCode, body }));
          response.on("error", reject);
        }).on("error", reject);
      });
      assert.equal(status, 200);
      assert.deepEqual(JSON.parse(body), [{ id: "forum1", slug: "saved-forum", name: "Saved forum", createdBy: { did: "did:web:alice.example.org", handle: "alice.example.org" } }]);
      break;
    } catch (error) {
      if (error.code !== "ECONNREFUSED" || Date.now() >= deadline) throw error;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }
'; then
  docker logs "$container"
  exit 1
fi
