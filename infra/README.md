# Operate the Open Online Forums pilot

The pilot serves `openonlineforums.org` from one Ubuntu VM. This guide assumes an active OVHcloud Public Cloud project, the domain and its dedicated `@openonlineforums.org` account, and a public image pipeline on protected `main`.

Run setup over SSH to enable application updates. The VM then pulls new releases automatically, even with your laptop off.

## What runs where

- **Operator workstation** — You plan and apply OVHcloud changes with OpenTofu, run setup over SSH to install or update host files, and update DNS manually. The project’s Nix flake pins the infrastructure tools and works on an Ubuntu workstation with Nix installed. [Nix flake](../flake.nix) · [Tool lock](../flake.lock)
- **GitHub Actions and GitHub Container Registry (GHCR)** — Pull requests, including those from contributor forks, run build and test checks subject to GitHub permissions and any required approval. The Infrastructure check uses OpenStack mocks and needs no OVHcloud access. When a change lands on protected `main`, CI runs the checks again. If they pass, the publish job pushes the image to GHCR and signs its digest with Cosign using the workflow’s GitHub identity. [CI workflow](../.github/workflows/ci.yml) · [GitHub fork approvals](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/approve-runs-from-forks)
- **OVHcloud VM** — The VM could also run the development shell with Nix installed. In this pilot, the flake supplies CLI tools on the workstation. The Ubuntu host supplies systemd, and setup installs Docker and Compose through APT. Compose runs the app and Caddy for HTTPS. A systemd timer checks `main` every five minutes, and the deployer verifies each image before pulling it. [Host installer](setup.sh) · [Timer](open-online-forums-deploy.timer) · [Deployer](deploy.sh)
- **ATproto personal data server (PDS)** — The dedicated account’s repository stores public forums and talks. Visitors sign in with their own accounts. The app writes as the dedicated account and credits each author’s DID and handle. An app restart clears browser sessions and pending sign-ins. [Account rules](../docs/domain/account.md) · [Authentication rules](../docs/domain/authentication.md)

## Secrets and access

| Secret | Where it lives and what it grants |
| --- | --- |
| OpenStack user password | Store it in the operator’s password manager. The regional OpenRC prompts for it and exports `OS_PASSWORD` to the provisioning shell. OpenTofu inherits it to manage resources in the project. |
| SSH private key | Keep it on the operator workstation. OpenTofu registers the public key from `deployment.tfvars` with OpenStack. Ubuntu adds that public key to `~ubuntu/.ssh/authorized_keys` at first boot, giving the operator SSH access as `ubuntu` and access to `sudo`. |
| OpenTofu encryption passphrase | Generate it once in the private pilot directory. The provisioning shell passes it to OpenTofu through `TF_ENCRYPTION` to encrypt local state and any saved plans. |
| PDS app password | Use the existing pilot app password or create one in the dedicated account’s settings. Enter it at the hidden SSH terminal prompt during setup. The app uses it over HTTPS to authenticate PDS writes. [Bluesky app passwords](https://bsky.app/settings/app-passwords) |
| TLS private keys | Caddy manages them in its private `caddy_data` Docker volume on the VM. [Compose](compose.yaml) · [Caddy data directory](https://caddyserver.com/docs/conventions#data-directory) |

The installer stores the app password in cleartext at `/etc/open-online-forums/pds-app-password`. The parent directory is root-owned with mode `0700`. The file is owned by UID and GID `1000` with mode `0400` so Compose can mount it read-only at `/run/secrets/pds_app_password` for the app alone. Host root, operators with `sudo` or Docker control, and anyone who can access the VM disk can obtain it. Code running in the app container can read it, so production code review protects access to the PDS account. [Installer](setup.sh) · [Compose](compose.yaml) · [App configuration](../production/config.ts)

Keep production credentials out of Git, CI, chat, shell arguments, `deployment.tfvars`, and OpenTofu state. GitHub supplies the publish job’s registry token and signing identity. The VM pulls the public image anonymously. Visitor OAuth uses public client metadata. [CI workflow](../.github/workflows/ci.yml) · [Hosted OAuth client](../src/adapters/authentication/atproto/index.ts)

## First deployment

### How OpenTofu tracks the VM

The `.tf` files declare the resources OpenTofu should manage. State maps each declaration to the actual OVHcloud resource so future runs can update it. The pilot keeps state in an encrypted local file named `terraform.tfstate`. [Resource configuration](main.tf) · [OpenTofu state](https://opentofu.org/docs/language/state/)

To manage the existing VM from another computer, restore the latest state file and its original passphrase along with the private inputs for the same project and region. Work from one authoritative state file and hand off the latest copy before another operator plans or applies changes.

### Prepare the OpenStack target

1. In the OVHcloud Console’s **Project** selector, hover over your Public Cloud project and copy its ID. Choose a region in Gravelines, France (`GRA`) that offers the Discovery instance. Use the exact region code shown by OVHcloud. [OVHcloud Public Cloud interface](https://docs.ovhcloud.com/en/guides/public-cloud/cross-functional/public-cloud-interface-walk-me)
2. In **Gestion du projet → Utilisateurs** (**Project Management → Users**), create or select an OpenStack user. Check **Afficher la matrice des rôles** for access to manage instances, key pairs, and security groups and read the public image and network. Store a generated password in your password manager. [OVHcloud OpenStack users](https://docs.ovhcloud.com/fr/guides/public-cloud/cross-functional/create-and-delete-a-user)
3. Download the regional OpenStack RC file from the user’s **…** menu. In Horizon select the same project and region, open **Compute → Images**, and copy the public Ubuntu 24.04 amd64 image UUID. [OVHcloud regional OpenRC](https://docs.ovhcloud.com/en/guides/public-cloud/cross-functional/compute-set-openstack-environment-variables) · [Horizon](https://docs.ovhcloud.com/fr/guides/public-cloud/cross-functional/introducing-horizon)

**Workstation only.** From a trusted checkout, enter the flake’s development shell. Then open a dedicated Bash shell without startup files and run the provisioning commands from the repository root. Run one command at a time and stop at the first error. If Bash closes, fix the cause and repeat the preceding steps in a new shell. [Nix development shell](https://nix.dev/manual/nix/latest/command-ref/new-cli/nix3-develop)

```bash
nix develop .#infra
env -u BASH_ENV bash --noprofile --norc
```

In the inner Bash shell, turn off tracing and clear inherited OpenStack and OpenTofu settings. Choose an absolute path on encrypted storage outside the repository. The example uses your home directory.

```bash
set +x
set -eu
unset "${!OS_@}" "${!TF_@}" "${!TOFU_@}"
umask 077
PILOT_DIR="$HOME/.local/state/open-online-forums-pilot"
install -d -m 700 "$PILOT_DIR"
```

Save the downloaded OpenRC as `openrc.sh` in that directory. For a new deployment, copy the variables template and generate the state passphrase once. These commands refuse to overwrite an existing file. If state already exists, restore its original passphrase from backup if needed.

```bash
(set -C; cat infra/deployment.tfvars.example > "$PILOT_DIR/deployment.tfvars")
[[ ! -e "$PILOT_DIR/terraform.tfstate" ]]
(set -C; openssl rand -hex 32 > "$PILOT_DIR/state-passphrase")
```

In your editor, fill in `deployment.tfvars` with the image UUID, your SSH `.pub` key line, and the public IPv4 address you will connect from with `/32` as `ssh_admin_cidr`. Create `openstack-target` with the 32-character hexadecimal project ID and exact region code on one line, separated by a space and ending with a newline. Confirm both values in the OVHcloud console. Give all four files mode `0600`. [Example inputs](deployment.tfvars.example)

```bash
chmod 600 "$PILOT_DIR"/{openrc.sh,openstack-target,deployment.tfvars,state-passphrase}
```

### Connect OpenTofu to your project and state

Source the trusted OpenRC and enter the OpenStack password at its prompt. The checks below confirm the username and password are set and that the project and region match the independent target file. A mismatch ends the shell. OpenTofu inherits the credentials when it connects.

```bash
set +u
source "$PILOT_DIR/openrc.sh"
set -eu
read -r pilot_project pilot_region < "$PILOT_DIR/openstack-target"
[[ $pilot_project =~ ^[0-9a-fA-F]{32}$ && $pilot_region =~ ^[A-Z0-9-]+$ ]]
[[ ${OS_PROJECT_ID:-${OS_TENANT_ID:-}} == "$pilot_project" &&
   ${OS_TENANT_ID:-$pilot_project} == "$pilot_project" &&
   ${OS_REGION_NAME:-} == "$pilot_region" ]]
[[ -n ${OS_USERNAME:-} && -n ${OS_PASSWORD:-} ]]
unset OS_CLOUD
export OS_PROJECT_ID="$pilot_project" OS_TENANT_ID="$pilot_project"
```

Use the `default` workspace and keep OpenTofu’s working data outside the checkout. The environment supplies the `pilot` key provider that the repository’s encryption settings use. Keep the original passphrase to reopen the encrypted state. [State and plan encryption](versions.tf)

```bash
export TF_DATA_DIR="$PILOT_DIR/tofu" TF_WORKSPACE=default
pilot_passphrase=$(<"$PILOT_DIR/state-passphrase")
[[ $pilot_passphrase =~ ^[0-9a-fA-F]{64}$ ]]
export TF_ENCRYPTION="key_provider \"pbkdf2\" \"pilot\" { passphrase = \"$pilot_passphrase\" }"
unset pilot_passphrase
```

### Preview the infrastructure changes

Use clean, committed infrastructure files. `init` installs the locked OpenStack provider and points the local backend at the private state file. `validate` checks the configuration. `plan` reads the current cloud resources and prints its proposed changes in the terminal. You can stop here with `exit`. [OpenTofu init](https://opentofu.org/docs/cli/commands/init/) · [OpenTofu plan](https://opentofu.org/docs/cli/commands/plan/)

```bash
tofu -chdir=infra init -input=false -lockfile=readonly \
  -backend-config="path=$PILOT_DIR/terraform.tfstate"
tofu -chdir=infra validate
tofu -chdir=infra plan -input=false -var-file="$PILOT_DIR/deployment.tfvars"
```

For a new deployment, expect `6 to add, 0 to change, 0 to destroy`. The six `+` entries are one SSH key pair, one security group, three ingress rules, and one VM. Confirm SSH (`22`) uses your `/32` and `80` and `443` are open to the public. The VM should use your regional Ubuntu image, the Discovery flavor (`d2-2` by default), `Ext-Net` for its public IPv4, and monthly billing metadata. Values such as assigned IDs and the IPv4 can show as `(known after apply)`. If the pilot already exists, use its existing state and review the proposed changes to that instance. [Resource configuration](main.tf)

### Apply when ready to incur charges

Check the region’s price first. Approving creation can start monthly billing, which continues while the VM is stopped. Run `git status --short -- infra flake.nix flake.lock .gitignore` and confirm it lists no changes. Use the same commit you planned from. `apply` generates a fresh plan. Review it and type `yes` at OpenTofu’s prompt only if it still matches your intent. [OpenTofu apply](https://opentofu.org/docs/cli/commands/apply/) · [OVHcloud billing](https://docs.ovhcloud.com/en/guides/public-cloud/cross-functional/analyze-billing)

```bash
tofu -chdir=infra apply -input=true -var-file="$PILOT_DIR/deployment.tfvars"
```

After apply succeeds, use `tofu -chdir=infra output public_ipv4` for the address and confirm the instance and billing mode in OVHcloud. Optionally run `tofu -chdir=infra state list` to see the resource addresses. Close the credential shell with `exit`. Back up the latest `terraform.tfstate`, `openstack-target`, and `deployment.tfvars` on private encrypted storage off the VM. Store a separate secure copy of the passphrase that unlocks that state.

### Optional audited provisioner

As an alternative to the native preview and apply steps, use `infra/provision.sh plan "$PILOT_DIR"` from the credential shell. Run `infra/provision.sh apply "$PILOT_DIR"` separately when ready to provision. The script uses the same target, inputs, and encrypted state. It checks file ownership and modes, verifies the target, and checks that infrastructure files are clean before planning an apply and again after you type `apply`. It applies the reviewed temporary encrypted plan and records the time, commit, target, resource changes, and outcome in the private `$PILOT_DIR/infrastructure.log`. The native procedure uses OpenTofu’s prompt and keeps the review in your terminal. [Provisioner](provision.sh)

### Point DNS at the VM and install the host software

Set the apex `A` record to the VM’s IPv4 address. Preserve the `_atproto` TXT and `www` records. The apex `AAAA` lookup should be empty for this IPv4 deployment. Install `dig` locally if needed.

Before accepting the first SSH connection, compare its ED25519 fingerprint with the VM’s host key fingerprint in the authenticated Horizon boot log or from `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub` in a trusted console session. [Horizon instance console and logs](https://docs.openstack.org/horizon/latest/en_GB/user/launch-instances.html#manage-an-instance)

```bash
VM_IPV4=203.0.113.10  # Replace with public_ipv4 from the apply.
dig +short A openonlineforums.org
dig +short AAAA openonlineforums.org
ssh -o HostKeyAlgorithms=ssh-ed25519 -o PreferredAuthentications=publickey "ubuntu@$VM_IPV4" true
```

Once DNS returns `public_ipv4` and the SSH test succeeds, run setup in a private terminal. Enter the dedicated account’s app password at the prompt. Setup transfers committed host files from `HEAD`, installs Docker and key-only SSH settings, enables unattended package upgrades, and queues the first deployment check. [Host installer](setup.sh)

```bash
infra/setup.sh "ubuntu@$VM_IPV4"
```

### Verify public reads and a publication

Look for `outcome=deployed` in the service journal to confirm acceptance. The deployer records it after HTTPS health and forum reads pass through Caddy. Run these same checks from your workstation to verify public access.

```bash
curl --fail --silent --show-error --write-out '\n' https://openonlineforums.org/api/healthz
curl --fail --silent --show-error --write-out '\n' https://openonlineforums.org/api/forums
```

Expect `{"ok":true}` and a JSON array. These checks exercise the public read path. To verify the app password, sign in with a verified ATproto account and create a forum and talk with content intended to stay public. Open the link signed out and check it again after an app restart. [Publication walkthrough](../docs/journeys/share_a_talk_idea_with_other_researchers/README.md)

## Ongoing operations

- **Install host changes.** Apply committed host files from a trusted checkout with `infra/setup.sh "ubuntu@$VM_IPV4"`. Setup creates `/etc/open-online-forums/pilot.env` on first install. Edit it on the host with `sudoedit` and preserve the account DID and collection namespace. Setup refreshes an existing release when Compose, Caddy, `pilot.env`, or the app password changes. [Host installer](setup.sh)
- **Read logs.** Run `sudo journalctl -u open-online-forums-deploy.service` for deployment commits, digests, and outcomes. Read `/var/lib/open-online-forums/setup` with `sudo` for installer outcomes. Use `sudo docker ps -a` to find the app or Caddy container, then `sudo docker logs --tail 100 CONTAINER_ID`.
- **Refresh or roll back.** On the VM, run `sudo /opt/open-online-forums/deploy.sh refresh` to recreate the containers using the current release. Run `sudo /opt/open-online-forums/deploy.sh rollback` to restore the previous accepted image and hold the replaced commit as rejected. Both use the current host configuration and the same PDS records. [Deployer](deploy.sh)

### Rotate credentials

- **PDS app password.** Create a replacement and run `infra/setup.sh "ubuntu@$VM_IPV4" --rotate` from your workstation. Enter it at the private prompt. After setup refreshes the release, verify a write, then revoke the old password in account settings. For suspected exposure, revoke it immediately and install the replacement on a trusted host. Refresh and rollback both use the current password file. [App passwords](https://bsky.app/settings/app-passwords)
- **SSH key.** The OpenStack key pair supplies the launch key. Rotate access to the running VM in `~ubuntu/.ssh/authorized_keys`. Keep the original SSH session open and add the new public key. Test a second connection using only the new private key and run `sudo -v` before removing the old public key. Then update `ssh_public_key` in private `deployment.tfvars` and review the OpenTofu plan for VM replacement before approving cloud-side changes. [OVHcloud SSH keys on existing instances](https://docs.ovhcloud.com/en/guides/public-cloud/compute/configuring-additional-ssh-keys)
- **OpenStack user password.** In the OVHcloud Console’s project user list, open **… → Generate a password → Generate**. This immediately invalidates the old password. Update your password manager and enter the new password at the next OpenRC prompt on your workstation. [OVHcloud OpenStack users](https://docs.ovhcloud.com/en/guides/public-cloud/cross-functional/create-and-delete-a-user)
- **OpenTofu state passphrase.** Back up the encrypted state and original passphrase. Use OpenTofu’s fallback encryption migration to re-encrypt state and verify it opens with the new passphrase before using the replacement in `state-passphrase`. [OpenTofu encryption migration](https://opentofu.org/docs/language/state/encryption/)

### Retry a rejected first release

On a failed new activation, the deployer attempts to restore the last accepted release. If the first activation fails, it removes the failed app container and records the rejected commit and digest. Check logs and fix the cause. For TLS failures, check that public DNS points to the VM. A newer commit with a signed image can deploy while the rejection marker exists.

To retry the same commit after fixing the cause, stop the timer and let any running deployment finish. Compare the rejected commit with `main`. Clear the marker only when you intend to retry that commit.

```bash
sudo systemctl stop open-online-forums-deploy.timer
sudo systemctl status open-online-forums-deploy.service
sudo cat /var/lib/open-online-forums/rejected
git ls-remote https://github.com/Bycelium/OpenOnlineForum.git refs/heads/main
```

To retry, run `sudo rm /var/lib/open-online-forums/rejected`. Restart the timer with `sudo systemctl start open-online-forums-deploy.timer` whether you clear the marker or keep it. Run `sudo systemctl start open-online-forums-deploy.service` to check immediately.
