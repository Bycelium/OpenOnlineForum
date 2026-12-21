# Hosted infrastructure

`openonlineforums.org` runs on one OVHcloud Ubuntu 24.04 amd64 VM. Docker Compose runs the app and Caddy. The dedicated `@openonlineforums.org` account stores public forums and talks in its ATproto PDS. [Resources](main.tf) · [Compose](compose.yaml)

| Change | Entry point |
| --- | --- |
| VM, cloud SSH key pair or firewall | Run OpenTofu from the workstation. [OpenTofu reference](#opentofu) |
| Compose, Caddy, installer or deployment units | Run `infra/setup.sh <ssh-target>` from the trusted checkout with key-based SSH and `sudo`. It transfers committed files from `HEAD` and enables the systemd timer. [Installer](setup.sh) |
| Application image | CI signs and publishes to GHCR after checks pass on protected `main` in the public repository. The VM checks the branch tip every five minutes and verifies the digest’s signature against the publishing workflow and commit. [CI](../.github/workflows/ci.yml) · [Timer](open-online-forums-deploy.timer) |

## OpenTofu

Use the locked OpenStack provider and the `default` workspace. The local backend stores encrypted state in `infra/.deploy/terraform.tfstate`. The PBKDF2 `pilot` key provider reads `infra/.deploy/state-passphrase` and trims surrounding whitespace. [Provider and encryption](versions.tf)

### Prepare the target and inputs

You need Nix with flakes enabled, an SSH key pair, DNS access, the dedicated ATproto account, and an active OVHcloud project. The OpenStack user needs access to instances, key pairs, images and security groups. Download the regional OpenRC from the user’s menu under **Project Management → Users**. Copy the public Ubuntu 24.04 amd64 image UUID from **Compute → Images** in Horizon for the same region. [OpenStack access](https://docs.ovhcloud.com/en/guides/public-cloud/cross-functional/create-and-delete-a-user) · [Regional OpenRC](https://docs.ovhcloud.com/en/guides/public-cloud/cross-functional/compute-set-openstack-environment-variables) · [Horizon](https://docs.ovhcloud.com/fr/guides/public-cloud/cross-functional/introducing-horizon)

From the repository root, enter `nix develop .#infra`, then run these commands. The variables template copy preserves an existing file. [Toolchain](../flake.nix)

```sh
cd infra
umask 077
install -d -m 0700 .deploy
cp -n deployment.tfvars.example .deploy/deployment.tfvars
chmod 0600 .deploy/deployment.tfvars
```

If you already have a passphrase, skip its creation. If state or a backup exists and the passphrase is missing, restore the original. Generate a passphrase once from `infra/` for fresh state.

```sh
set -C
openssl rand -hex 32 > .deploy/state-passphrase
set +C
chmod 0600 .deploy/state-passphrase
```

Before planning, edit `.deploy/deployment.tfvars`. Set `image_id` to the Ubuntu 24.04 amd64 image UUID for the selected region, `ssh_public_key` to the full line from your SSH `.pub` file, and `ssh_admin_cidr` to the public IPv4 address you connect from with `/32`, replacing the example address. `flavor_name` is optional and defaults to `d2-2`. [Example inputs](deployment.tfvars.example)

Save the downloaded OpenRC as `infra/.deploy/openrc.sh`. From `infra/`, set its permissions and source it. Enter the OpenStack password at the prompt and verify `OS_PROJECT_ID` (or `OS_TENANT_ID`) and `OS_REGION_NAME` against the intended OVHcloud project and region.

```bash
chmod 0600 .deploy/openrc.sh
source .deploy/openrc.sh
```

### Plan and apply

Initialize and plan from `infra/`. A fresh plan shows six additions covering the SSH key pair, security group, three ingress rules, and VM. [Resource configuration](main.tf)

```sh
tofu init -lockfile=readonly
tofu plan -var-file=.deploy/deployment.tfvars
```

Use `tofu apply -var-file=.deploy/deployment.tfvars` from `infra/` when ready to provision. Review the fresh plan before approving. Confirming creation starts billing for the VM.

If `infra/.deploy/` is lost, restore the inputs and encrypted state with the separately backed-up passphrase. If state is unavailable, import existing resources before applying changes.

## Host and credentials

After apply, run `VM_IPV4=$(tofu output -raw public_ipv4)` from `infra/`. Point the apex `A` record at that address, remove any apex `AAAA` pointing elsewhere, and preserve `_atproto` TXT for the handle. Verify public DNS with `dig +short A openonlineforums.org` if `dig` is installed separately. Check the SSH host fingerprint against the OVHcloud console before accepting it.

Create an app password for `@openonlineforums.org`. Once DNS resolves to the VM, return to the repository root and run setup in the same shell. Enter the app password at the SSH terminal prompt. [App passwords](https://bsky.app/settings/app-passwords)

```bash
cd ..
infra/setup.sh "ubuntu@$VM_IPV4"
```

The installer creates `/etc/open-online-forums/pilot.env` once. Preserve the PDS account DID and collection namespace across releases. The cloud key pair supplies the launch key. Existing SSH access is controlled by `~ubuntu/.ssh/authorized_keys`. [Host defaults](setup.sh)

Run setup with `--rotate` to replace the PDS app password. Setup reads it from a hidden SSH prompt and stores it in cleartext at `/etc/open-online-forums/pds-app-password`, owned by UID `1000` with mode `0400` inside the root-owned `0700` directory. Compose mounts it read-only for the app alone. Verify a PDS write before revoking the old password. [Installer](setup.sh) · [App password mount](compose.yaml)

## Release operations

The `open-online-forums-deploy.service` journal records `outcome=deployed` after HTTPS `/api/healthz` and `/api/forums` pass. These probes exercise public reads. On activation failure, the deployer attempts to restore the last accepted release or remove the failed app container if no release exists. Subsequent polls skip the commit recorded in `/var/lib/open-online-forums/rejected`. [Deployer](deploy.sh)

Verify public access from the workstation. Expect `{"ok":true}` and a JSON array, respectively.

```sh
curl -fsS https://openonlineforums.org/api/healthz
curl -fsS https://openonlineforums.org/api/forums
```

On the VM, `sudo /opt/open-online-forums/deploy.sh refresh` recreates the current release. `sudo /opt/open-online-forums/deploy.sh rollback` requires a previous accepted image and holds the replaced commit as rejected. Both use the current host configuration, app password, and PDS records.
