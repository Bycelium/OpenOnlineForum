# Hosted infrastructure

`openonlineforums.org` runs on one OVHcloud Ubuntu 24.04 amd64 VM. Docker Compose runs the app and Caddy. The dedicated `@openonlineforums.org` account stores public forums and talks in its ATproto PDS. [Resources](main.tf) · [Compose](compose.yaml)

| Change | Entry point |
| --- | --- |
| VM, cloud SSH key pair or firewall | From the checkout root, run `infra/provision.sh plan` to preview or `infra/provision.sh apply` to approve changes. `nix develop .#infra` provides OpenTofu. Confirmed applies are recorded in `infra/.deploy/infrastructure.log`. [Toolchain](../flake.nix) · [Provisioner](provision.sh) |
| Compose, Caddy, installer or deployment units | Run `infra/setup.sh <ssh-target>` from the trusted checkout with key-based SSH and `sudo`. It transfers committed files from `HEAD` and enables the systemd timer. [Installer](setup.sh) |
| Application image | CI signs and publishes to GHCR after checks pass on protected `main` in the public repository. The VM checks the branch tip every five minutes and verifies the digest’s signature against the publishing workflow and commit. [CI](../.github/workflows/ci.yml) · [Timer](open-online-forums-deploy.timer) |

## OpenTofu

The operator owns the Git-ignored `infra/.deploy/` directory with mode `0700`. Source the regional OpenRC on the workstation. Use the locked `terraform-provider-openstack/openstack` provider and `default` workspace. With native `tofu -chdir=infra`, use `-var-file=.deploy/deployment.tfvars` and absolute paths for the backend `path` (`infra/.deploy/terraform.tfstate`) and `TF_DATA_DIR` (`infra/.deploy/tofu/`). `TF_ENCRYPTION` supplies the PBKDF2 `pilot` key provider for encrypted state and saved plans. [Provider and encryption](versions.tf)

`deployment.tfvars` defines `image_id`, `ssh_public_key`, `ssh_admin_cidr`, and optional `flavor_name` (default `d2-2`). The wrapper also requires `state-passphrase` with 64 hex digits and `openstack-target` with a 32-digit hexadecimal project ID, a space, and the region matching OpenRC on one newline-terminated line. Keep all three inputs in `infra/.deploy/`, owned by the operator with mode `0600`. [Example inputs](deployment.tfvars.example) · [Provisioner](provision.sh)

If `infra/.deploy/` is lost, restore the inputs and encrypted state with the separately backed-up passphrase. If state is unavailable, import existing resources before applying changes.

## Host and credentials

Point the apex `A` record at `public_ipv4` and preserve `_atproto` TXT for the ATproto handle. The installer creates `/etc/open-online-forums/pilot.env` once. Preserve the PDS account DID and collection namespace across releases. The cloud key pair supplies the launch key. Existing SSH access is controlled by `~ubuntu/.ssh/authorized_keys`. [Host defaults](setup.sh)

Run setup with `--rotate` to replace the PDS app password. Setup reads it from a hidden SSH prompt and stores it in cleartext at `/etc/open-online-forums/pds-app-password`, owned by UID `1000` with mode `0400` inside the root-owned `0700` directory. Compose mounts it read-only for the app alone. Verify a PDS write before revoking the old password. [Installer](setup.sh) · [App password mount](compose.yaml)

## Release operations

The `open-online-forums-deploy.service` journal records `outcome=deployed` after HTTPS `/api/healthz` and `/api/forums` pass. These probes exercise public reads. On activation failure, the deployer attempts to restore the last accepted release or remove the failed app container if no release exists. Subsequent polls skip the commit recorded in `/var/lib/open-online-forums/rejected`. [Deployer](deploy.sh)

On the VM, `sudo /opt/open-online-forums/deploy.sh refresh` recreates the current release. `sudo /opt/open-online-forums/deploy.sh rollback` requires a previous accepted image and holds the replaced commit as rejected. Both use the current host configuration, app password, and PDS records.
