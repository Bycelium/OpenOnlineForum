# Email operations

## Prepare hosted email

Create a Lettermint Live project, complete account verification, and verify the sender domain. Set up broadcast and transactional routes, a monitored reply mailbox, a postal address, and a host Project API token. Record the route slugs for setup. [Account verification](https://lettermint.co/docs/platform/onboarding/compliance-verification) · [Domain verification](https://lettermint.co/docs/platform/domains/introduction) · [Routes](https://lettermint.co/docs/platform/projects-and-routes/routes) · [API tokens](https://lettermint.co/docs/platform/projects-and-routes/api-tokens)

Create a Live delivery webhook scoped to both routes at `https://openonlineforums.org/api/email/forum/events`. Enable `message.created`, `message.sent`, `message.delivered`, `message.soft_bounced`, `message.hard_bounced`, and `message.spam_complaint`. Record its signing secret with the `whsec_` prefix. After deployment, send a test event from the dashboard and verify a successful response. [Webhooks](https://lettermint.co/docs/platform/webhooks/introduction)

The installer prompts for sender, reply address, postal address, token, route slugs, and webhook secret. Keep the same provider project and routes while deliveries await reconciliation. [Idempotency scope](https://lettermint.co/docs/platform/emails/idempotency) · [Host setup](README.md#host-and-credentials)

## Local preview

Use the project and verified sender above, or prepare a separate Live project. Create a dedicated local Project API token and record the route slugs. A project token can send through any route in that project. Local test-address events on shared routes need no local webhook. [API tokens](https://lettermint.co/docs/platform/projects-and-routes/api-tokens) · [Routes](https://lettermint.co/docs/platform/projects-and-routes/routes)

Run `pnpm run setup` from the repository root and provide the requested mail settings. Confirm the suggested sender, monitored reply address, postal address, and route slugs match your configuration. The token prompt is hidden. The ignored `.env` stores settings in plain text and new files use mode `0600`. Run `chmod 600 .env` if an existing file grants group or other permissions. Keep the hosted token out of the local file. Restart the demo after editing it.

Start `pnpm dev`. With complete settings, `ok@lettermint.dev` goes to Lettermint preview with quota-free simulated delivery. Other addresses remain captured locally. A blank token keeps all mail offline. Invalid or incomplete settings with a token produce a diagnostic and keep the demo offline. The preview server, CI, and local PDS demo always capture mail offline. [Test addresses](https://lettermint.co/docs/platform/emails/sending-test-emails)

1. Subscribe to **Urban Bird Ecology** with `ok@lettermint.dev`. In another browser profile, sign in as Bob and publish a talk in that forum.
2. Enter `next-day` in the Vite terminal. Follow the terminal link to [Lettermint Emails](https://app.lettermint.co/emails) and open the message in **Preview** or **Raw**. Viewing content requires **View message content** permission. [Email activity](https://lettermint.co/docs/platform/emails/activity)
3. Keep the server running. Open the message's footer unsubscribe link on the demo machine and confirm. Subscribe again, then open the rejoin message and confirm its link.

For a rejection, check the terminal diagnostic, Live project token, verified sender domain, route slugs and types, and account verification. Lettermint acceptance confirms handoff. Check activity for delivery.

## Verify hosted email after deploying

1. While signed out, subscribe to a forum with your own mailbox address. Check for the signup acknowledgement. Sign in as a verified ATproto account and publish a talk intended for that forum.
2. After the next 16:00 UTC cutoff, find the provider handoff under **Email Activity** and open the digest in your inbox. Follow the session link while signed out. Inspect the raw message for `List-Unsubscribe` with the app’s `https://openonlineforums.org/api/email/forum/one-click` URL and `List-Unsubscribe-Post: List-Unsubscribe=One-Click`.
3. Preview the footer’s **Unsubscribe** link and use the mailbox’s one-click action. Reopen the footer link to check that the subscription has stopped. When a later digest arrives after rejoining, use the footer confirmation page to check its submit action.
4. Submit the same address through the forum form again. Open the confirmation in your inbox and select **Confirm rejoin**. An earlier digest’s opt-out still applies to the subscription that received it.
5. Check Lettermint’s webhook delivery history for a successful response to the digest’s `message.created` event and to the rejoin message’s event. [Lettermint activity](https://lettermint.co/docs/platform/emails/activity) · [Delivery webhooks](https://lettermint.co/docs/platform/webhooks/introduction)

## Reconcile a held digest

A held digest blocks later digests for the same forum and address until the app resolves its handoff. On the VM, inspect the opaque delivery key, provider message ID when known, and first attempt time without displaying addresses or message content.

```sh
sudo sqlite3 -readonly /var/lib/open-online-forums/mail/forum-emails.sqlite \
  "SELECT key, provider_message_id, json_extract(record, '$.firstAttemptAt')
   FROM forum_email_outbox WHERE kind = 'digest' AND status = 'held';"
```

Match a held row to Lettermint’s message history using its provider message ID or the `oof_delivery_id` metadata and original attempt time. Retry the original failed webhook delivery from the Lettermint dashboard if available. A verified message-created or later delivery event lets the app reconcile the original message. Keep the row on hold when the dashboard cannot establish the outcome. [Lettermint activity](https://lettermint.co/docs/platform/emails/activity) · [Webhook retry](https://lettermint.co/docs/platform/webhooks/introduction#retry-a-failed-delivery)

## Back up and restore mail state

The private SQLite database stores addresses, opt-outs, digest history, and pending mail. Use SQLite’s online backup command from the VM, then keep the snapshot in encrypted storage with restricted access. [SQLite command-line shell](https://sqlite.org/cli.html)

```sh
sudo install -d -m 0700 /var/backups/open-online-forums
sudo sh -ec '
  umask 077
  mail_db=/var/lib/open-online-forums/mail/forum-emails.sqlite
  snapshot=/var/backups/open-online-forums/forum-emails-$(date -u +%Y%m%dT%H%M%SZ).sqlite
  sqlite3 -readonly "$mail_db" ".backup $snapshot"
  sqlite3 -readonly "$snapshot" "PRAGMA integrity_check"
'
```

For a restore, choose a snapshot with current opt-outs and known handoffs. Reconcile any later opt-outs, suppressions, and accepted or uncertain deliveries before resuming the app. On the VM, replace the sample backup pathname and expect `ok` from the integrity check. Pause deploy polling, stop the app under the deployment lock, and keep its old database and sidecars together in the protected state directory.

```sh
snapshot=/var/backups/open-online-forums/forum-emails-20261221T160000Z.sqlite
sudo sqlite3 -readonly "$snapshot" 'PRAGMA integrity_check'
sudo systemctl stop open-online-forums-deploy.timer
sudo flock -w 900 /var/lib/open-online-forums/deploy.lock bash -ec '
  test "$(sqlite3 -readonly "$1" "PRAGMA integrity_check")" = ok
  state=/var/lib/open-online-forums
  read -r commit digest < "$state/releases"
  APP_IMAGE=ghcr.io/bycelium/openonlineforum@$digest SITE_HOST=openonlineforums.org docker compose \
    --project-name open-online-forums --project-directory /opt/open-online-forums \
    --env-file /dev/null --file /opt/open-online-forums/compose.yaml stop app
  previous=$(mktemp -d "$state/mail-previous.XXXXXXXX")
  mail_db=$state/mail/forum-emails.sqlite
  install -o 1000 -g 1000 -m 0600 -- "$1" "$mail_db.restore"
  for file in "$mail_db" "$mail_db-wal" "$mail_db-shm" "$mail_db-journal"; do
    if [ -e "$file" ]; then mv -- "$file" "$previous/"; fi
  done
  mv -- "$mail_db.restore" "$mail_db"
' _ "$snapshot"
sudo /opt/open-online-forums/deploy.sh refresh
sudo systemctl start open-online-forums-deploy.timer
```
