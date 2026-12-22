# Hosted infrastructure

`openonlineforums.org` runs on one OVHcloud Ubuntu 24.04 amd64 VM. Docker Compose runs the app and Caddy. The dedicated `@openonlineforums.org` account stores public forums and talks in its ATproto PDS. Each participant stores public bookmarks in their own repository. [Resources](main.tf) · [Compose](compose.yaml)

| Change | Entry point |
| --- | --- |
| VM or cloud SSH key pair | Run OpenTofu from the workstation. [OpenTofu reference](#opentofu) |
| Firewall on the running VM | Edit the Ubuntu host rules. [Host firewall](#host-firewall) |
| Compose, Caddy, installer or deployment units | Run `infra/setup.sh <ssh-target>` from the trusted checkout with key-based SSH and `sudo`. It transfers committed files from `HEAD` and enables the systemd timer. [Installer](setup.sh) |
| Application image | CI signs and publishes to GHCR after checks pass on protected `main` in the public repository. The VM checks the branch tip every five minutes and verifies the digest’s signature against the publishing workflow and commit. [CI](../.github/workflows/ci.yml) · [Timer](open-online-forums-deploy.timer) |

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

Prepare the site host, account DID, PDS HTTPS URL, collection namespace, and an [app password](https://bsky.app/settings/app-passwords) for `@openonlineforums.org`. Prepare the [hosted email inputs](email.md#prepare-hosted-email). Once DNS resolves to the VM, run these commands from `infra/` in the same shell. Setup waits for cloud-init and checks the host firewall before requesting credentials or installing Docker. [Installer](setup.sh)

```bash
VM_IPV4=$(tofu output -raw public_ipv4)
cd ..
infra/setup.sh "ubuntu@$VM_IPV4"
```

Enter the prepared inputs at the prompts. Setup creates `/etc/open-online-forums/.env` owned by UID and GID `1000` with mode `0400` inside a root-owned `0700` directory. Compose mounts it read-only at `/run/secrets/forum_config`. The cloud key pair supplies the launch key. Existing SSH access is controlled by `~ubuntu/.ssh/authorized_keys`. [Installer](setup.sh) · [Compose](compose.yaml)

On reruns, setup preserves existing settings and refreshes the current image, which can briefly interrupt service. Check the existing site, PDS, and mail settings before activation. Preserve the PDS DID and collection namespace and the `/var/lib/open-online-forums/appview` and `/var/lib/open-online-forums/mail` directories across releases. Setup creates those directories owned by UID and GID 1000.

To rotate settings, edit the hosted file on the VM and refresh the app. Create replacement credentials before rotating them. Keep its ownership `1000:1000` and mode `0400`.

```sh
sudoedit /etc/open-online-forums/.env
sudo /opt/open-online-forums/deploy.sh refresh
```

Refresh recreates the app using the same accepted image digest and can briefly interrupt service. Look for `outcome=refreshed`. If the deployment lock is held, wait for the other operation to finish and retry. Verify a PDS write or a real mail delivery and webhook response, as applicable, before revoking previous credentials. Health checks cover public reads and do not verify the mail provider. If refresh or verification fails, restore the previous values and refresh again. See the [email runbook](email.md) for provider checks and mail state operations.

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

### Verify publication and public interest

Use a forum and talk approved for permanent publication and two accounts whose owners agree to the public test. Tell the participant that marking interest publishes a record under their DID. Copies may remain elsewhere after removal.

1. Follow [Share a talk idea with other researchers](../docs/journeys/share_a_talk_idea_with_other_researchers/README.md) with a verified ATproto account. Create the forum, publish the talk and open the shared link while signed out. Check the public count includes the author once. As the author, confirm the talk appears under **My interests** and has no toggle.
2. Check that normal hosted sign-in shows **Your interest is public on ATproto**. Verify `/oauth-client-metadata.json` uses the deployment's HTTPS callback and advertises `authorization_code` and `refresh_token`. For the default namespace, the full scope is `atproto repo:org.openonlineforums.bookmark?action=create&action=delete`. The [repository permission](https://atproto.com/specs/permission#repo) covers only bookmark creation and deletion. The app password belongs to the forum and talk repository.
3. In a separate browser, follow [Find the sessions I want to attend](../docs/journeys/find_the_sessions_i_want_to_attend/README.md). Open the talk signed out, select **I'm interested** and check that the sign-in page explains the interest is public. Cancel at the provider. Verify the count and participant repository are unchanged. Retry with the second account and approve the requested access. Check the original talk opens, the count rises by one and reloading keeps it there. Verify one record at `at://<participant DID>/<LEXICON_NAMESPACE>.bookmark/<talk ID>` with `session` equal to `at://<PDS_DID>/<LEXICON_NAMESPACE>.talk/<talk ID>`. The signed-out page should show the same total.
4. Check the hosted session cookie has `Secure`, `HttpOnly`, `SameSite=Lax` and a 12-hour lifetime. The server holds the [OAuth grant](https://atproto.com/specs/oauth) in memory for that browser session. Signing out, expiry and application restart discard access. Authentication with identity permission alone still permits forum creation and publication. If the provider granted identity alone, sign in again with bookmark permission before marking or removing interest.
5. During planned maintenance, restart the app and reopen both public URLs. Verify the total persists. Sign in again as the participant, open **My interests**, select **I'm not interested anymore** and confirm the count falls by one and the record is gone. Check the same talk link still works.

### Maintain the AppView

The AppView is a versioned, rebuildable SQLite projection of the application PDS records. A complete snapshot stays available across restarts while the PDS is unreachable. Before the first complete snapshot, public data requests return 503 and the `/api/forums` activation probe waits for recovery until its deadline, then activation fails. Failed synchronization retries with backoff. Restart the app with `sudo /opt/open-online-forums/deploy.sh refresh` to request a fresh synchronization. A schema version change rebuilds the projection, and rollback to an older image must preserve the older version's usable data or rebuild it from the PDS. Keep the PDS available when rebuilding or rolling back to an image without a compatible saved snapshot.

On startup the app checks the repository head and downloads a fresh export when it differs from the saved snapshot. Confirmed site writes update the view immediately. After external changes to forums or talks, run `sudo /opt/open-online-forums/deploy.sh refresh` to check and reconcile the view.

During a planned recovery check, start with a complete snapshot and arrange an interruption of the app's access to the application PDS. Restart the app. Verify the directory, forum and talk links still open from the snapshot. Restore connectivity and confirm the next synchronization picks up the current repository head.

To rebuild a suspect forum index even when the PDS commit has not changed, stop the deployment timer and wait for any active deployment job as described in [Retry a rejected first activation](#retry-a-rejected-first-activation). Confirm the application PDS is reachable and stop the app container. Under `/var/lib/open-online-forums/appview`, move only `appview.sqlite` and its SQLite files `appview.sqlite-wal`, `appview.sqlite-shm` and `appview.sqlite-journal`, where present, into a new protected backup directory.

**Leave `appview.sqlite.interests` and all of its SQLite files in place.** That database holds the list of known participants. Avoid a wildcard such as `appview.sqlite*`, which would include it. Run `sudo /opt/open-online-forums/deploy.sh refresh`, verify that `/api/forums` returns the expected records and check interest counts. If rebuilding fails, stop the app, set aside the failed forum index and restore the saved forum files before restarting. Resume the timer after verification.

### Maintain participant bookmarks

On first startup after the upgrade, the app creates `${APPVIEW_PATH}.interests` in the existing writable mount. Keep the same application DID and lexicon namespace during upgrades, host moves and rollbacks. Existing talks already count their authors. Migration requires no edits to the published talks or writes on behalf of their authors.

The app remembers participant DIDs encountered during bookmark operations. It resolves each known participant's current PDS and reads the public collection at startup and every 15 minutes. A successful scan replaces that participant's indexed bookmarks, including external changes and deletions. Failed scans retain the last successful result. With a participant's agreement, ask them to remove their own test record in another client. After the next scan, reload the talk and verify the count falls. If the participant moves PDS, check the DID resolves to the new host and repeat the check there.

Back up `/var/lib/open-online-forums/appview/appview.sqlite.interests` using SQLite’s `.backup` command and check `PRAGMA integrity_check` on the backup. Keep a recent copy in restricted storage. A forum export cannot recover the list of participant DIDs. If the interest database is lost, pause deployments and stop the app. Set aside the current interest database with any journal, WAL and SHM files. Restore the checked backup at the same path with owner `1000:1000` and mode `0600`. Refresh the release and verify counts after synchronization before resuming deployments. Participants missing from the backup become known again through later bookmark actions.

### Retry a rejected first activation

On the VM, stop the timer with `sudo systemctl stop open-online-forums-deploy.timer`. Check `systemctl status open-online-forums-deploy.service` and let any active service job finish. Check the journal with `sudo journalctl -u open-online-forums-deploy.service`, resolve the cause, and compare the rejected SHA from `sudo cat /var/lib/open-online-forums/rejected` with the current SHA from `git ls-remote https://github.com/Bycelium/OpenOnlineForum.git refs/heads/main`.

Run `sudo rm /var/lib/open-online-forums/rejected` only once you confirm the marker names the current `main` commit you intend to retry. Start the service with `sudo systemctl start open-online-forums-deploy.service`. Resume the timer with `sudo systemctl start open-online-forums-deploy.timer` even if the retry fails. If `main` has moved, keep the marker and resume the timer to pick up the new commit.
