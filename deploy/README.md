# Deploy the hosted pilot

The planned hosted release runs at `openonlineforums.org` on an OVHcloud Public Cloud d2-2 instance in France. Docker Compose runs the app behind Caddy, which obtains and renews HTTPS certificates. The application stores public forum and talk records in a dedicated Open Online Forums ATproto account's PDS repository. Any verified ATproto account can publish, and anyone can read public pages.

## Prepare the host and account

Provision the instance with Ubuntu and configure DNS so the root `A` record for `openonlineforums.org` points to its public IPv4 address. Publish an `AAAA` record when IPv6 is configured. Allow inbound TCP ports 80 and 443 and restrict SSH access to administrators. Install Docker Engine and its Compose plugin. Keep the Caddy volumes across releases.

Create a dedicated Open Online Forums account with a provider such as Bluesky and create an app password. Set `PDS_URL` to the account's actual HTTPS PDS endpoint, which may differ from the provider's website. Record the account DID and keep it stable. ATproto account migration can preserve the DID if the account moves to another PDS. Keep the `org.openonlineforums` collection namespace fixed after publishing records.

Prepare the deployment directory and secret file on the host. Compose mounts the password read-only. The image's `node` user has numeric UID 1000 and must be able to read the file.

```sh
sudo install -d -m 0755 -o "$(id -un)" -g "$(id -gn)" /opt/open-online-forums
sudo install -d -m 0700 /etc/open-online-forums
sudoedit /etc/open-online-forums/pds-app-password
sudo chown 1000:1000 /etc/open-online-forums/pds-app-password
sudo chmod 0400 /etc/open-online-forums/pds-app-password
sudoedit /etc/open-online-forums/pilot.env
sudo chmod 0600 /etc/open-online-forums/pilot.env
```

Put the app password on one line in the password file. Set the release tag, PDS endpoint, and account DID in `pilot.env`.

```dotenv
APP_IMAGE=open-online-forums:release-tag
SITE_HOST=openonlineforums.org
PDS_URL=https://pds.example.org
PDS_DID=did:plc:replace-with-the-application-did
PDS_APP_PASSWORD_SOURCE=/etc/open-online-forums/pds-app-password
LEXICON_NAMESPACE=org.openonlineforums
```

## Install a release

Build an image for the instance architecture from the repository root. Use a unique tag for each release and set the same tag in `pilot.env`.

```sh
tag="open-online-forums:$(git rev-parse --short HEAD)"
docker build --platform linux/amd64 -t "$tag" .
docker save -o open-online-forums.tar "$tag"
scp open-online-forums.tar deploy/compose.yaml deploy/Caddyfile ubuntu@HOST_IPV4:/opt/open-online-forums/
ssh ubuntu@HOST_IPV4
```

On the host, load the image and check the configuration and mounted secret before starting Compose.

```sh
cd /opt/open-online-forums
env_file=/etc/open-online-forums/pilot.env
sudo docker load -i open-online-forums.tar
sudo docker compose --env-file "$env_file" config --quiet
sudo docker compose --env-file "$env_file" run --rm --no-deps app test -r /run/secrets/pds_app_password
sudo docker compose --env-file "$env_file" up -d
sudo docker compose --env-file "$env_file" ps
```

## Verify and operate

Check `https://openonlineforums.org/api/healthz` for `{"ok":true}` and confirm `/oauth-client-metadata.json` contains the HTTPS client ID and callback. Open the directory while signed out. Sign in with an ATproto account, create a forum, publish a talk, and open its public link in a separate browser. Confirm the application DID owns the PDS records and the records credit the creator's account. Restart the application container and reopen the talk link. Restarting ends browser sessions, while the PDS retains records.

Record the host address, DNS records, release tag, PDS endpoint, and application DID for handoff. Keep the password in the host secret file. Use `sudo docker compose --env-file /etc/open-online-forums/pilot.env logs` from the deployment directory to inspect services. To roll back, restore the previous `APP_IMAGE` and run `sudo docker compose --env-file /etc/open-online-forums/pilot.env up -d`. Retain the account DID, namespace, and Caddy volumes. Records published by either release remain in the PDS.
