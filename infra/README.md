# Host Open Online Forums

This guide provisions the first hosted release at `openonlineforums.org` using OVHcloud Public Cloud and deploys releases from [Bycelium/OpenOnlineForum](https://github.com/Bycelium/OpenOnlineForum). The first publication creates real public records. Every verified ATproto account can publish and anyone can read.

## Prepare GitHub

1. Review the repository, its history, and security settings before changing its visibility to public. Enable private vulnerability reporting.
2. Protect `main` and require pull requests to pass **Application**, **HTTP and UI**, **ATproto**, and **Infrastructure**. The publish job runs only for the public repository on protected `main` after these checks pass. Pull requests, private repositories, and unprotected branches do not publish.
3. Make the GHCR `openonlineforum` package public. If the package does not exist yet, run the CI workflow manually on protected `main` with **Actions**, **CI**, and **Run workflow**, then set its package visibility to public. Future pushes to protected `main` publish signed images after the checks pass.

## Provision the host

Create an OVHcloud Public Cloud project. Select an available France `GRA` region and find the region-specific UUID of the Ubuntu 24.04 amd64 image in the OVH OpenStack dashboard. The configuration provisions a monthly billed d2-2 instance with a public IPv4 address. Download the OpenRC for the same project and region and keep it private. Keep credentials and logs private and never paste them into chat.

From a trusted checkout with Nix installed, enter the infrastructure shell. Create a private directory on encrypted storage outside the checkout and give it mode 700. The example below uses a directory under your home directory. Ensure that location is encrypted.

```sh
nix develop .#infra
PILOT_DIR="$HOME/.local/state/open-online-forums-pilot"
install -d -m 700 "$PILOT_DIR"
cp infra/deployment.tfvars.example "$PILOT_DIR/deployment.tfvars"
chmod 600 "$PILOT_DIR/deployment.tfvars"
$EDITOR "$PILOT_DIR/deployment.tfvars"
```

Edit `deployment.tfvars` with the image UUID, your existing SSH public key line, and your current public IPv4 address followed by `/32` as `ssh_admin_cidr`. The included `d2-2` default selects the instance size. Create `openstack-target` containing the 32-character hexadecimal OVH OpenStack project ID and the exact region code from `OS_REGION_NAME` in the OpenRC on one line, separated by a space. Use a private editor and set its permissions to 600. Generate the encryption passphrase once and preserve it with the state.

```sh
(umask 077; $EDITOR "$PILOT_DIR/openstack-target")
chmod 600 "$PILOT_DIR/openstack-target"
(umask 077; set -o noclobber; openssl rand -hex 32 > "$PILOT_DIR/state-passphrase")
```

Source the OpenRC for the pinned project and region, then inspect and apply the plan. The apply command creates a fresh plan, asks for `apply`, and requires the infrastructure checkout to be clean. Review the displayed plan before confirming.

```sh
source /absolute/path/to/private-openrc.sh
infra/provision.sh plan "$PILOT_DIR"
infra/provision.sh apply "$PILOT_DIR"
```

Record the public IPv4 shown by the apply. The confirmed apply logs its UTC timestamps, checkout commit, OpenStack project and region, planned resource addresses and actions, and outcome in `$PILOT_DIR/infrastructure.log`. Back up the encrypted state and its passphrase separately from the VM, along with the private directory needed to manage the instance. Never share credentials, state, or logs.

## Set up the host and DNS

Point the root `A` record for `openonlineforums.org` to the instance IPv4 address. Leave the `_atproto` TXT and `www` records unchanged. Do not add an `AAAA` record. Confirm DNS returns the instance address and verify SSH key access as `ubuntu` before setup. Install `dig` separately if your machine lacks it.

```sh
dig +short A openonlineforums.org
ssh ubuntu@VPS_IPV4 true
```

Run the following command from the trusted local checkout. It transfers the required files from committed `HEAD`, so commit those files and keep them clean before running it. It opens an SSH terminal for sudo and asks privately for the dedicated account’s PDS app password on first setup. The installer configures key-only SSH.

```sh
infra/setup.sh ubuntu@VPS_IPV4
```

The public account is `@openonlineforums.org`, with DID `did:plc:cwzlyxctdcmvn6lim5eq7gr5` and PDS `https://scalycap.us-west.host.bsky.network`. The account owns records under `org.openonlineforums`. Preserve its DID and collection namespace across releases and any future PDS migration. To replace the app password, run `infra/setup.sh ubuntu@VPS_IPV4 --rotate` and enter the replacement privately.

With a deployed release, setup runs `deploy.sh refresh` automatically after a password rotation or a change to `compose.yaml`, `Caddyfile`, or `pilot.env`. Once setup has recorded the configuration, rerunning it with the same configuration skips the refresh and leaves a healthy release running. On the host, read `/var/lib/open-online-forums/setup` with `sudo` for setup outcomes, UTC timestamps, and checkout commits. Keep the log private.

## Verify and operate

The `open-online-forums-deploy.timer` checks protected `main` every five minutes and starts `open-online-forums-deploy.service` to deploy its signed image after verifying it. Setup queues the first check. It checks HTTPS health and `/api/forums` before accepting a release. Check the site from your machine.

```sh
curl --fail --silent --show-error https://openonlineforums.org/api/healthz
curl --fail --silent --show-error https://openonlineforums.org/api/forums
```

Expect `{"ok":true}` from the health endpoint and an array from the forums endpoint. Open the public directory while signed out. Separately sign in with a verified ATproto account, create a forum, publish a talk, and open its public link in another browser. The application account owns the records and credits the creator's DID and handle.

On the host, use the deploy script to restore the previous release or manually recreate the current release with the host configuration.

```sh
sudo /opt/open-online-forums/deploy.sh rollback
sudo /opt/open-online-forums/deploy.sh refresh
```

Rollback retains public records written by either release. Inspect deployment logs with `sudo journalctl -u open-online-forums-deploy.service`. They record UTC timestamps, commit SHAs, image digests, and outcomes. Keep logs private.

If the first deployment fails because DNS or TLS was not ready, fix DNS and inspect the service log and rejected marker before retrying. The marker contains the rejected commit and digest. Stop the timer, compare the commit with the current `main` commit, and remove the marker only after resolving the failure. Start the service and re-enable the timer.

```sh
sudo systemctl stop open-online-forums-deploy.timer
sudo journalctl -u open-online-forums-deploy.service
sudo cat /var/lib/open-online-forums/rejected
git ls-remote https://github.com/Bycelium/OpenOnlineForum.git refs/heads/main
sudo rm /var/lib/open-online-forums/rejected
sudo systemctl start open-online-forums-deploy.service
sudo systemctl start open-online-forums-deploy.timer
```
