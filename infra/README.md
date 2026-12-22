# Hosted infrastructure

`openonlineforums.org` runs on one OVHcloud Ubuntu 24.04 amd64 VM. Docker Compose runs the app and Caddy. The dedicated `@openonlineforums.org` account stores public forums and talks in its ATproto PDS. [Resources](main.tf) · [Compose](compose.yaml)

| Change | Entry point |
| --- | --- |
| VM or cloud SSH key pair | Run OpenTofu from the workstation. [OpenTofu reference](#opentofu) |
| Firewall on the running VM | Edit the Ubuntu host rules. [Host firewall](#host-firewall) |
| Compose, Caddy, installer or deployment units | Run `infra/setup.sh <ssh-target>` from the trusted checkout with key-based SSH and `sudo`. It transfers committed files from `HEAD` and enables the systemd timer. [Installer](setup.sh) |
| Application image | CI signs and publishes to GHCR after checks pass on protected `main` in the public repository. The VM checks the branch tip every five minutes and verifies the digest’s signature against the publishing workflow and commit. [CI](../.github/workflows/ci.yml) · [Timer](open-online-forums-deploy.timer) |

## Email setup

A fresh operator can use one Lettermint Live project for local delivery checks and hosted delivery. Complete production account verification and verify a sender domain with the Return-Path, DKIM, and DMARC records shown in Lettermint. Choose a monitored reply mailbox and a postal address for the footer. Create broadcast and transactional routes and copy their actual slugs. Create separate Project API tokens for local checks and the host. Both tokens can send through the project's routes. The Free plan includes one project and 300 emails per month shared by both environments. [Account verification](https://lettermint.co/docs/platform/onboarding/compliance-verification) · [Domain verification](https://lettermint.co/docs/platform/domains/introduction) · [Routes](https://lettermint.co/docs/platform/projects-and-routes/routes) · [API tokens](https://lettermint.co/docs/platform/projects-and-routes/api-tokens) · [Pricing](https://lettermint.co/pricing)

Use a mailbox you control for hosted verification. Local test-address events can arrive on shared routes and do not require a local webhook.

### Local Lettermint preview

Install the [development dependencies](../CONTRIBUTING.md#set-up-the-development-environment). In Lettermint, open **Projects → your Live project → API tokens → Create API token** and create a dedicated local Project API token. It can send through any route in the project. Keep the hosted token out of the local file. Check the broadcast and transactional slugs under **Routes**. [API tokens](https://lettermint.co/docs/platform/projects-and-routes/api-tokens) · [Routes](https://lettermint.co/docs/platform/projects-and-routes/routes)

Run `pnpm run setup` from the checkout root. It prompts for missing sender, reply address, postal address, token, and route slugs. Press Enter to accept a suggested value or type another. The suggested sender is `Open Online Forums <forums@openonlineforums.org>`, with `broadcast` and `outgoing` route slugs. Confirm the domain is verified, the route slugs match the dashboard, and the suggested reply mailbox is monitored. The suggested postal address is `Bycelium, 9 villa Wagram-Saint-Honoré, 75008 Paris, France` and appears in both messages. The token prompt is hidden. The ignored `.env` stores settings in plain text. New files use mode `0600`. Run `chmod 600 .env` if an existing file grants group or other permissions. Edit it and restart the demo to change settings. [Registered office](https://annuaire-entreprises.data.gouv.fr/entreprise/bycelium-919837187) · [Email content requirements](https://lettermint.co/acceptable-use)

Run `pnpm dev` and follow the [local preview walkthrough](../CONTRIBUTING.md#check-lettermint-preview-locally). The Live test address `ok@lettermint.dev` produces quota-free simulated delivery. All other addresses are captured locally. [Test addresses](https://lettermint.co/docs/platform/emails/sending-test-emails)

### Prepare hosted email

Create a Live delivery webhook scoped to both routes at `https://openonlineforums.org/api/email/forum/events`. Enable `message.created`, `message.sent`, `message.delivered`, `message.soft_bounced`, `message.hard_bounced`, and `message.spam_complaint`. Copy its signing secret, including the `whsec_` prefix. After deployment, use the dashboard's **Send test event** and verify a successful response. [Lettermint webhooks](https://lettermint.co/docs/platform/webhooks/introduction)

Keep the hosted Project API token, sender settings, route slugs, and webhook secret ready for the host installer. Continue with [OpenTofu](#opentofu) to provision a fresh host, then follow [Host and credentials](#host-and-credentials). The host and local demo each have their own `.env`. The host file also contains `LETTERMINT_WEBHOOK_SECRET`.

## Existing VM

On the existing VM, skip provisioning. From the repository root of the trusted committed checkout, before merging the first email-enabled release, run `infra/setup.sh ubuntu@<existing-ip>`. Supply the same PDS identity and collection namespace, a new or existing PDS app password, and the [Lettermint settings](#prepare-hosted-email). If `/etc/open-online-forums/.env` already exists, check its PDS, site, and mail settings before activation because setup preserves it. Setup refreshes the existing image and can briefly interrupt service. The timer activates the signed image once it is published.

## OpenTofu

Use the locked OpenStack provider and the `default` workspace. The local backend stores encrypted state in `infra/.deploy/terraform.tfstate`. The PBKDF2 `pilot` key provider reads `infra/.deploy/state-passphrase` and trims surrounding whitespace. [Provider and encryption](versions.tf)

### Prepare the target and inputs

You need a committed checkout, Nix with flakes enabled, an SSH key pair with key-based access and sudo on the host, DNS access, the dedicated ATproto account, and an active OVHcloud project. The OpenStack user needs access to instances, key pairs, and images. [OpenStack access](https://docs.ovhcloud.com/en/guides/public-cloud/cross-functional/create-and-delete-a-user)

Choose an OpenStack compute region enabled for your project where `d2-2` is available and Horizon lists public Ubuntu 24.04 under **Compute → Images**. `GRA` is the Gravelines site label. Use the exact enabled region code, such as `GRA11` if it is available to your project. Download the matching OpenRC from the user’s menu under **Project Management → Users**. [Region availability](https://www.ovhcloud.com/fr/public-cloud/regions-availability/) · [Regional OpenRC](https://docs.ovhcloud.com/en/guides/public-cloud/cross-functional/compute-set-openstack-environment-variables)

From the repository root, enter `nix develop .#infra`, then run these commands. The variables template copy preserves an existing file. Mode `0700` limits directory access to the owner, and `0600` limits file read and write access to the owner. [Toolchain](../flake.nix)

```sh
cd infra
umask 077
install -d -m 0700 .deploy
cp -n deployment.tfvars.example .deploy/deployment.tfvars
```

If you already have a passphrase, skip its creation. If state or a backup exists and the passphrase is missing, restore the original. Generate a passphrase once from `infra/` for fresh state.

```sh
set -C
openssl rand -hex 32 > .deploy/state-passphrase
set +C
```

Before planning, edit `.deploy/deployment.tfvars`. Set `ssh_public_key` to the full line from your SSH `.pub` file and `ssh_admin_cidr` to the public IPv4 address you connect from with `/32`, replacing the example address. `flavor_name` is optional and defaults to `d2-2`. [Example inputs](deployment.tfvars.example)

Save the downloaded OpenRC as `infra/.deploy/openrc.sh`. Once all three files exist, set their permissions from `infra/` and source the OpenRC. Enter the OpenStack password at the prompt and verify `OS_PROJECT_ID` (or `OS_TENANT_ID`) and `OS_REGION_NAME` against the intended OVHcloud project and region.

```bash
chmod 0600 .deploy/{deployment.tfvars,state-passphrase,openrc.sh}
source .deploy/openrc.sh
echo "$OS_REGION_NAME"
```

### Plan and apply

Initialize and plan from `infra/`. A fresh plan adds two resources, the `open-online-forums-pilot` SSH key pair and the VM with cloud-init. The project’s default OpenStack security group must allow public TCP `80` and `443` and TCP `22` from `ssh_admin_cidr`. The provider selects the latest public Ubuntu 24.04 image for creation. Existing VMs keep their boot disks when newer images appear. [Resource configuration](main.tf)

```sh
tofu init -lockfile=readonly
tofu plan -var-file=.deploy/deployment.tfvars
```

To resume a partial apply that created only the key pair, keep the encrypted state and passphrase and confirm the OpenRC region is the same. Run `tofu state list` from `infra/` and verify it includes `openstack_compute_keypair_v2.pilot`. The next plan should add only the VM and show zero destroys.

After planning succeeds, use `tofu apply -var-file=.deploy/deployment.tfvars` from `infra/`. Review the fresh plan before approving. On an existing deployment, stop and verify the project, region, and state if the plan shows unexpected creations or replacements. Confirming creation starts billing for the VM.

If `infra/.deploy/` is lost, restore the inputs and encrypted state with the separately backed-up passphrase. If state is unavailable, import existing resources before applying changes.

## Host and credentials

After apply, view the VM address with `tofu output -raw public_ipv4` from `infra/`. Point the apex `A` record at that address, remove any apex `AAAA` pointing elsewhere, and preserve `_atproto` TXT for the handle. Verify public DNS with `dig +short A openonlineforums.org` if `dig` is installed separately. Check the SSH host fingerprint against the OVHcloud console before accepting it.

Create an app password for `@openonlineforums.org` and prepare the [hosted email settings](#prepare-hosted-email). Use the account DID, its PDS HTTPS URL, and the existing collection namespace for the setup prompts. Preserve the `_atproto` TXT record that resolves the account handle. Once DNS resolves to the VM, run these commands from `infra/` in the same shell. Setup waits for cloud-init and checks the host firewall before requesting credentials or installing Docker. [App passwords](https://bsky.app/settings/app-passwords) · [Installer](setup.sh)

```bash
VM_IPV4=$(tofu output -raw public_ipv4)
cd ..
infra/setup.sh "ubuntu@$VM_IPV4"
```

On a fresh host, enter the site host, PDS settings, PDS app password, and hosted mail settings at the prompts. Setup creates `/etc/open-online-forums/.env` owned by UID and GID `1000` with mode `0400` inside a root-owned `0700` directory. It contains the app settings and credentials, including `SITE_HOST`, `PDS_URL`, `PDS_DID`, `LEXICON_NAMESPACE`, `PDS_APP_PASSWORD`, sender settings, route slugs, token, and webhook secret. Compose mounts it read-only for the app at `/run/secrets/forum_config`. Preserve the PDS account DID and collection namespace across releases. The cloud key pair supplies the launch key. Existing SSH access is controlled by `~ubuntu/.ssh/authorized_keys`. [Installer](setup.sh) · [Compose](compose.yaml)

Setup preserves existing settings on reruns. Setup also creates `/var/lib/open-online-forums/appview` and `/var/lib/open-online-forums/mail` owned by UID and GID 1000. Preserve both directories across container recreation and releases.

The mail settings in each `.env` are `MAIL_FROM`, `MAIL_REPLY_TO`, `MAIL_POSTAL_ADDRESS`, `LETTERMINT_TOKEN`, `LETTERMINT_BROADCAST_ROUTE`, and `LETTERMINT_TRANSACTIONAL_ROUTE`. The hosted file also has `LETTERMINT_WEBHOOK_SECRET`. Compose supplies the host's `APPVIEW_PATH` and `MAIL_DATABASE_FILE` paths separately from the `.env`. [Compose](compose.yaml)

To rotate settings, edit the hosted file on the VM and refresh the app. For a token rotation, create a replacement Project API token first. Keep its ownership `1000:1000` and mode `0400`.

```sh
sudoedit /etc/open-online-forums/.env
sudo /opt/open-online-forums/deploy.sh refresh
```

Refresh recreates the app using the same accepted image digest and can briefly interrupt service. Look for `outcome=refreshed`. If the deployment lock is held, wait for the other operation to finish and retry. Verify a PDS write or a real mail delivery and webhook response, as applicable, before revoking previous credentials. Health checks cover public reads and do not verify the mail provider. If refresh or verification fails, restore the previous values and refresh again. Keep the same provider project and routes while deliveries are awaiting reconciliation. [API tokens](https://lettermint.co/docs/platform/projects-and-routes/api-tokens) · [Idempotency scope](https://lettermint.co/docs/platform/emails/idempotency)

## Host firewall

OpenTofu renders `infra/firewall.nft.tftpl` with `ssh_admin_cidr`. On first boot, cloud-init writes the rules to `/etc/nftables.conf` and enables `nftables.service` to load them at boot. Once loaded, the `inet oof` table filters incoming packets in `ingress` before Docker DNAT. It limits SSH on TCP `22` to `ssh_admin_cidr` and allows public TCP `80` and `443` and required networking traffic. OpenTofu ignores `user_data` updates on existing VMs to avoid replacement. [Resource configuration](main.tf) · [Ubuntu nftables](https://documentation.ubuntu.com/security/security-features/network/firewall/nftables/)

On the VM, confirm cloud-init has finished and inspect the active chain. If the firewall fails to load at boot, SSH and Docker can still start. Recheck the rules with the same `nft` command after a reboot.

```sh
sudo cloud-init status --wait
sudo nft list chain inet oof ingress
```

When the SSH source address changes, update `ssh_admin_cidr` in `.deploy/deployment.tfvars` for future VMs. On the running VM, keep the current SSH session open and add the new CIDR with `sudoedit /etc/nftables.conf`. Run `sudo nft -c -f /etc/nftables.conf` to validate and `sudo systemctl reload nftables` to apply. Verify a second SSH connection from the new address before removing the old CIDR and repeating validation and reload. Use OVHcloud rescue mode to repair the file if SSH is unavailable. [Ubuntu nftables](https://documentation.ubuntu.com/security/security-features/network/firewall/nftables/) · [OVHcloud rescue mode](https://docs.ovhcloud.com/en/guides/public-cloud/compute/put-an-instance-in-rescue-mode)

## Release operations

Setup configures Cosign under the deployment service’s `HOME` (`/var/lib/open-online-forums`) to use `https://sigstore.github.io/root-signing` because the production CDN can return HTTP 403 on OVH. Sigstore publishes signed TUF metadata to this GitHub-hosted repository before the CDN, and Cosign verifies it with its embedded trust root before checking release signatures. [Sigstore publishing](https://github.com/sigstore/root-signing#operation) · [Installer](setup.sh)

The `open-online-forums-deploy.service` journal records `outcome=deployed` after HTTPS `/api/healthz` and `/api/forums` pass. These probes exercise public reads. On activation failure, the deployer attempts to restore the last accepted release or remove the failed app container if no release exists. Polls skip the commit recorded in `/var/lib/open-online-forums/rejected`. A `signature_unverified` outcome is retried on the next poll without creating a rejection marker. [Deployer](deploy.sh)

Verify public access from the workstation. Expect `{"ok":true}` and a JSON array, respectively.

```sh
curl -fsS https://openonlineforums.org/api/healthz
curl -fsS https://openonlineforums.org/api/forums
```

On the VM, `sudo /opt/open-online-forums/deploy.sh refresh` recreates the current accepted release. `sudo /opt/open-online-forums/deploy.sh rollback` requires a previous accepted image and holds the replaced commit as rejected. Both use the current host configuration, app password, and PDS records.

### Maintain the AppView

The AppView is a versioned, rebuildable SQLite projection of the application PDS records. A complete snapshot stays available across restarts while the PDS is unreachable. Before the first complete snapshot, public data requests return 503 and the `/api/forums` activation probe waits for recovery until its deadline, then activation fails. Failed synchronization retries with backoff. Restart the app with `sudo /opt/open-online-forums/deploy.sh refresh` to request a fresh synchronization. A schema version change rebuilds the projection, and rollback to an older image must preserve the older version's usable data or rebuild it from the PDS. Keep the PDS available when rebuilding or rolling back to an image without a compatible saved snapshot.

On startup the app checks the repository head and downloads a fresh export when it differs from the saved snapshot. Confirmed site writes update the view immediately. The app does not routinely poll for external edits. After changes made outside the site, run `sudo /opt/open-online-forums/deploy.sh refresh` to check and reconcile the view.

To rebuild a suspect index even when the PDS commit has not changed, first stop the deployment timer and wait for any active deployment service job as described in [Retry a rejected first activation](#retry-a-rejected-first-activation). Confirm the PDS is reachable. Stop the app container, move the entire `/var/lib/open-online-forums/appview` directory to a new unused backup name, and create a fresh directory at the original path owned by `1000:1000` with mode `0700`. Moving the directory preserves the SQLite database and its sidecar files together. Run `sudo /opt/open-online-forums/deploy.sh refresh`, verify that `/api/forums` returns a valid array and expected records, then resume the timer. Keep the backup until the rebuilt view has been verified. If rebuilding fails, stop the app and restore the saved directory before restarting it.

### Verify hosted email after deploying

1. While signed out, subscribe to a forum with your own mailbox address. Check for the signup acknowledgement. Sign in as a verified ATproto account and publish a talk intended for that forum.
2. After the next 16:00 UTC cutoff, find the provider handoff under **Email Activity** and open the digest in your inbox. Follow the session link while signed out. Inspect the raw message for `List-Unsubscribe` with the app’s `https://openonlineforums.org/api/email/forum/one-click` URL and `List-Unsubscribe-Post: List-Unsubscribe=One-Click`.
3. Preview the footer’s **Unsubscribe** link and use the mailbox’s one-click action. Reopen the footer link to check that the subscription has stopped. When a later digest arrives after rejoining, use the footer confirmation page to check its submit action.
4. Submit the same address through the forum form again. Open the confirmation in your inbox and select **Confirm rejoin**. An earlier digest’s opt-out still applies to the subscription that received it.
5. Check Lettermint’s webhook delivery history for a successful response to the digest’s `message.created` event and to the rejoin message’s event. [Lettermint activity](https://lettermint.co/docs/platform/emails/activity) · [Delivery webhooks](https://lettermint.co/docs/platform/webhooks/introduction)

### Reconcile a held digest

A held digest blocks later digests for the same forum and address until the app resolves its handoff. On the VM, inspect the opaque delivery key, provider message ID when known, and first attempt time without displaying addresses or message content.

```sh
sudo sqlite3 -readonly /var/lib/open-online-forums/mail/forum-emails.sqlite \
  "SELECT key, provider_message_id, json_extract(record, '$.firstAttemptAt')
   FROM forum_email_outbox WHERE kind = 'digest' AND status = 'held';"
```

Match a held row to Lettermint’s message history using its provider message ID or the `oof_delivery_id` metadata and original attempt time. Retry the original failed webhook delivery from the Lettermint dashboard if available. A verified message-created or later delivery event lets the app reconcile the original message. Keep the row on hold when the dashboard cannot establish the outcome. [Lettermint activity](https://lettermint.co/docs/platform/emails/activity) · [Webhook retry](https://lettermint.co/docs/platform/webhooks/introduction#retry-a-failed-delivery)

### Back up and restore mail state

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

### Retry a rejected first activation

On the VM, stop the timer with `sudo systemctl stop open-online-forums-deploy.timer`. Check `systemctl status open-online-forums-deploy.service` and let any active service job finish. Check the journal with `sudo journalctl -u open-online-forums-deploy.service`, resolve the cause, and compare the rejected SHA from `sudo cat /var/lib/open-online-forums/rejected` with the current SHA from `git ls-remote https://github.com/Bycelium/OpenOnlineForum.git refs/heads/main`.

Run `sudo rm /var/lib/open-online-forums/rejected` only once you confirm the marker names the current `main` commit you intend to retry. Start the service with `sudo systemctl start open-online-forums-deploy.service`. Resume the timer with `sudo systemctl start open-online-forums-deploy.timer` even if the retry fails. If `main` has moved, keep the marker and resume the timer to pick up the new commit.
