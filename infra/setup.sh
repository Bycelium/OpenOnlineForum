#!/usr/bin/env bash
set +x
set -euo pipefail

readonly unit=open-online-forums-deploy
readonly cosign_version=v3.1.7
readonly cosign_sha=51c91de4d1a42872db0067b48518175e8cb08f6c1d53c21bdc8cb1c552f53afe
script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
readonly script_dir
# shellcheck source=infra/deploy.sh
source "$script_dir/deploy.sh"

fail() {
  printf '%s\n' "$*" >&2
  exit 1
}

usage() {
  printf 'Usage: %s --local | SSH_TARGET\n' "$0"
}

write_env_entry() {
  local key=$1 value=$2 quote="'" LC_ALL=C
  [[ $value == *[^[:space:]]* && $value != *[[:cntrl:]]* ]] || fail "Supply a nonempty single-line value for $key."
  if [[ $value == *"'"* ]]; then
    if [[ $value != *'`'* ]]; then
      quote='`'
    elif [[ $value != *'"'* && $value != *'\n'* ]]; then
      quote='"'
    else
      fail "The value for $key contains quotes or escapes that .env cannot represent."
    fi
  fi
  printf '%s=%s%s%s\n' "$key" "$quote" "$value" "$quote"
}

prompt_env_entry() {
  local key=$1 label=$2 default=${3:-} value
  if [[ -n $default ]]; then label="$label [$default]"; fi
  case $key in
    PDS_APP_PASSWORD|LETTERMINT_TOKEN|LETTERMINT_WEBHOOK_SECRET)
      IFS= read -rs -p "$label: " value </dev/tty || fail 'Could not read configuration from the terminal.'
      printf '\n' >/dev/tty
      ;;
    *) IFS= read -r -p "$label: " value </dev/tty || fail 'Could not read configuration from the terminal.' ;;
  esac
  value=${value:-$default}
  if [[ $key == MAIL_FROM ]]; then reply_default=$(sender_mailbox "$value"); fi
  write_env_entry "$key" "$value"
}

sender_mailbox() {
  local address=$1 LC_ALL=C
  local atom='[A-Za-z0-9_+%-]+' label='[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?'
  if [[ $address =~ \ \<([^<>]+)\>$ ]]; then address=${BASH_REMATCH[1]}; fi
  if [[ $address =~ ^$atom(\.$atom)*@$label(\.$label)+$ && ${#address} -le 254 ]]; then
    local mailbox=${address%@*}
    if (( ${#mailbox} <= 64 )); then printf '%s' "$address"; fi
  fi
}

mail_entry_needed() {
  [[ -z $missing || $'\n'$missing$'\n' == *$'\n'"$1"$'\n'* ]]
}

prompt_mail_entry() {
  if mail_entry_needed "$1"; then prompt_env_entry "$@"; fi
}

prompt_mail_env() {
  local missing=${2:-} reply_default=${3:-}
  if [[ $1 == local ]]; then
    printf '%s\n' 'Press Enter to accept a bracketed default or type your own value.' >&2
  fi
  prompt_mail_entry MAIL_FROM 'From address on your verified sender domain' 'Open Online Forums <forums@openonlineforums.org>'
  prompt_mail_entry MAIL_REPLY_TO 'Reply-To mailbox you monitor' "$reply_default"
  prompt_mail_entry MAIL_POSTAL_ADDRESS 'Business address shown in every email footer' 'Bycelium, 9 villa Wagram-Saint-Honoré, 75008 Paris, France'
  if mail_entry_needed LETTERMINT_TOKEN; then
    if [[ $1 == local ]]; then
      printf '%s\n' \
        'In Lettermint, go to Projects → your Live project → API tokens → Create API token.' \
        'Use a separate token (lm_) for local sends. Keep production and Team tokens out of this file.' >&2
      prompt_env_entry LETTERMINT_TOKEN 'Paste the local Project API token (input hidden, then press Enter)'
    else
      prompt_env_entry LETTERMINT_TOKEN 'Paste the hosted Project API token (input hidden, then press Enter)'
    fi
  fi
  if mail_entry_needed LETTERMINT_BROADCAST_ROUTE || mail_entry_needed LETTERMINT_TRANSACTIONAL_ROUTE; then
    printf '%s\n' 'Check the actual slugs on the Routes page for your project.' >&2
  fi
  prompt_mail_entry LETTERMINT_BROADCAST_ROUTE 'Broadcast route slug for digests' broadcast
  prompt_mail_entry LETTERMINT_TRANSACTIONAL_ROUTE 'Transactional route slug for rejoin confirmations' outgoing
  if [[ $1 != local ]]; then
    prompt_env_entry LETTERMINT_WEBHOOK_SECRET 'Paste the webhook signing secret (whsec_, input hidden, then press Enter)'
  fi
}

update_local_env() {
  node --input-type=module - "$script_dir/../src/adapters/email/lettermint/config.ts" "$@" <<'JS'
import { existsSync, linkSync, lstatSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseEnv } from 'node:util';
const [parser, file, candidate] = process.argv.slice(2);
const { parseLocalMailConfig } = await import(pathToFileURL(parser));
const fields = [
  'MAIL_FROM', 'MAIL_REPLY_TO', 'MAIL_POSTAL_ADDRESS', 'LETTERMINT_TOKEN',
  'LETTERMINT_BROADCAST_ROUTE', 'LETTERMINT_TRANSACTIONAL_ROUTE',
];
try {
  const existing = existsSync(file);
  const info = existing ? lstatSync(file) : undefined;
  if (info && (!info.isFile() || info.uid !== process.getuid())) {
    throw new Error('The project .env must be a regular file you own.');
  }
  const previous = existing ? readFileSync(file, 'utf8') : '';
  const env = parseEnv(previous);
  if (env.LETTERMINT_WEBHOOK_SECRET !== undefined) {
    throw new Error('Keep LETTERMINT_WEBHOOK_SECRET in the hosted .env.');
  }
  const missing = fields.filter(key => !env[key]?.trim());
  if (!candidate) {
    if (info && (info.mode & 0o077)) {
      console.error('The existing .env grants access to other users. Run chmod 600 .env from the checkout root.');
    }
    if (missing.length) {
      const sender = env.MAIL_FROM?.trim() ?? '';
      const address = / <([^<>]+)>$/.exec(sender)?.[1] ?? sender;
      const { normalizeDeliveryEmail } = await import(new URL('../../../domain/delivery_email.ts', pathToFileURL(parser)));
      const reply = missing.includes('MAIL_REPLY_TO') && normalizeDeliveryEmail(address);
      if (reply) console.log(`reply=${reply}`);
      console.log(missing.join('\n'));
    } else {
      if (!parseLocalMailConfig(previous)) throw new Error('Set LETTERMINT_TOKEN to a nonempty single-line value.');
    }
  } else {
    const entries = readFileSync(candidate, 'utf8');
    const additions = parseEnv(entries);
    if (Object.keys(additions).length !== missing.length || missing.some(key => !additions[key]?.trim())) {
      throw new Error('The project .env changed during setup. Run setup again.');
    }
    const newline = previous.includes('\r\n') ? '\r\n' : '\n';
    const append = (input, lines) => input + (input && !input.endsWith('\n') ? newline : '') + lines.join(newline) + newline;
    const lines = entries.trimEnd().split('\n');
    let updated = lines.reduce((input, line) => {
      const equals = line.indexOf('=');
      const key = line.slice(0, equals);
      if (env[key] === undefined) return append(input, [line]);
      const blank = new RegExp(`^([ \\t]*(?:export[ \\t]+)?${key}[ \\t]*=[ \\t]*)(?:['"\x60][ \\t]*['"\x60])?([ \\t]*(?:#[^\\r\\n]*)?)(?=\\r?$)`, 'm');
      const filled = input.replace(blank, (_, before, comment) => before + line.slice(equals + 1) + comment);
      return filled === input ? append(input, [line]) : filled;
    }, previous);
    const expected = { ...env, ...additions };
    const preservesValues = input => {
      const merged = parseEnv(input);
      return Object.keys(merged).length === Object.keys(expected).length &&
        Object.entries(expected).every(([key, value]) => merged[key] === value);
    };
    if (!preservesValues(updated)) {
      updated = append(previous, lines);
      if (!preservesValues(updated)) {
        throw new Error('Could not fill missing mail settings without changing existing values.');
      }
    }
    if (!parseLocalMailConfig(updated)) throw new Error('Set LETTERMINT_TOKEN to a nonempty single-line value.');
    writeFileSync(candidate, updated);
    if (existing) renameSync(candidate, file);
    else linkSync(candidate, file);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
JS
}

setup_local() (
  local file=$1 missing reply_default='' candidate action=Created
  umask 077
  if [[ -e $file || -L $file ]]; then
    [[ -f $file && ! -L $file && -O $file ]] || fail 'The project .env must be a regular file you own.'
    action=Updated
  fi
  missing=$(update_local_env "$file") || return 1
  if [[ -n $missing ]]; then
    if [[ $missing == reply=* ]]; then
      reply_default=${missing%%$'\n'*}
      reply_default=${reply_default#reply=}
      missing=${missing#*$'\n'}
    fi
    printf '%s\n' \
      'Setup saves the token in plain text in the Git-ignored checkout root .env (mode 0600).' \
      'Setup sends no email. Local delivery uses quota-free Lettermint preview for ok@lettermint.dev.' \
      'A Live Project API token can send through every outbound route in its project.' >&2
    candidate=$(mktemp "$file.XXXXXXXX")
    trap 'rm -f -- "$candidate"' EXIT
    prompt_mail_env local "$missing" "$reply_default" >"$candidate"
    update_local_env "$file" "$candidate" || return 1
    printf '%s .env with mode 0600.\n' "$action"
  else
    printf 'Using the existing .env.\n'
  fi
  printf 'Run pnpm dev and follow the local delivery walkthrough in CONTRIBUTING.md.\n'
)

prompt_host_env() {
  printf '%s\n' 'Press Enter to accept a bracketed default or type your own value.' >&2
  prompt_env_entry SITE_HOST 'Public hostname' openonlineforums.org
  prompt_env_entry PDS_URL 'PDS HTTPS origin' https://scalycap.us-west.host.bsky.network
  prompt_env_entry PDS_DID 'PDS account DID' did:plc:cwzlyxctdcmvn6lim5eq7gr5
  prompt_env_entry LEXICON_NAMESPACE 'Permanent collection namespace' org.openonlineforums
  prompt_env_entry PDS_APP_PASSWORD 'PDS app password for the forum account (input hidden, then press Enter)'
  prompt_mail_env hosted
}

download() {
  curl --disable --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
    --connect-timeout 10 --max-time 180 --retry 3 --output "$2" "$1"
}

require_host_firewall() {
  local enabled ruleset
  if ! systemctl is-active --quiet nftables.service ||
     ! enabled=$(systemctl is-enabled nftables.service) || [[ $enabled != enabled ]]; then
    fail 'nftables.service must be active and enabled at boot. Run sudo systemctl status nftables.service.'
  fi
  if ! ruleset=$(nft --numeric-priority list table inet oof) || ! awk '
    /^\tflags .*dormant/ { dormant = 1 }
    /^\tchain ingress \{$/ { ingress = 1 }
    /^\t\}$/ { ingress = 0 }
    ingress && /^\t\ttype filter hook prerouting priority -150; policy drop;$/ { default_drop = 1 }
    END { exit !(default_drop && !dormant) }
  ' <<<"$ruleset"; then
    fail 'The live inet oof ingress chain must use prerouting priority mangle and policy drop. Run sudo nft list table inet oof.'
  fi
}

install_host() (
  local commit=$1 scratch cloud_init_status ssh_config effective lock_fd config_digest
  local deploy_dir=/opt/open-online-forums
  local config_dir=/etc/open-online-forums
  local state_dir=/var/lib/open-online-forums
  local config_file=$config_dir/.env candidate site_host next_env=''
  local timer_paused=false
  export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
  export DEBIAN_FRONTEND=noninteractive
  [[ $EUID == 0 ]] || fail 'The host installer requires sudo.'
  [[ $commit =~ ^[0-9a-f]{40}$ ]] || fail 'Invalid host installer arguments.'
  # shellcheck source=/dev/null
  . /etc/os-release
  [[ ${ID:-} == ubuntu && ${VERSION_ID:-} == 24.04 && $(dpkg --print-architecture) == amd64 ]] ||
    fail 'The host installer requires Ubuntu 24.04 amd64.'

  printf 'Waiting for cloud-init to finish.\n'
  # Cloud-init may print progress dots before its final status.
  if ! cloud_init_status=$(cloud-init status --wait) || [[ ! $cloud_init_status =~ ^[.[:space:]]*status:\ done$ ]]; then
    fail 'Cloud-init must finish successfully. Run sudo cloud-init status --long for details.'
  fi
  require_host_firewall

  umask 077
  scratch=$(mktemp -d)
  # The EXIT trap calls this function when the host installer subshell ends.
  # shellcheck disable=SC2317,SC2329
  cleanup() {
    local status=$?
    if [[ $timer_paused == true ]]; then
      systemctl start "$unit.timer" || status=1
    fi
    if (( status != 0 )) && [[ -d $state_dir ]]; then
      printf '%s outcome=failed commit=%s\n' "$(date -u +%FT%TZ)" "$commit" >> "$state_dir/setup" || true
    fi
    if [[ -n $next_env ]]; then rm -f -- "$next_env"; fi
    rm -rf -- "$scratch"
    exit "$status"
  }
  trap cleanup EXIT
  install -d -o root -g root -m 0700 "$config_dir" "$state_dir"
  if systemctl is-active --quiet "$unit.timer"; then
    systemctl stop "$unit.timer"
    timer_paused=true
  fi
  exec {lock_fd}>"$state_dir/deploy.lock"
  flock -w 900 "$lock_fd" || fail 'Timed out waiting for the deployment lock.'
  if [[ -e $config_file || -L $config_file ]]; then
    [[ -f $config_file && ! -L $config_file && $(stat -c '%u:%g:%a' "$config_file") == 1000:1000:400 ]] ||
      fail 'The hosted .env must be a regular file owned by UID and GID 1000 with mode 0400.'
    candidate=$config_file
  else
    candidate=$scratch/hosted.env
    prompt_host_env >"$candidate"
  fi
  site_host=$(read_site_host "$candidate") || fail 'Set a valid SITE_HOST in the hosted .env.'

  apt-get update
  apt-get install -y --no-install-recommends bash ca-certificates coreutils curl git jq sqlite3 unattended-upgrades util-linux
  install -d -m 0755 /etc/apt/keyrings
  download https://download.docker.com/linux/ubuntu/gpg "$scratch/docker.asc"
  install -o root -g root -m 0644 "$scratch/docker.asc" /etc/apt/keyrings/docker.asc
  cat > "$scratch/docker.sources" <<'EOF'
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: noble
Components: stable
Architectures: amd64
Signed-By: /etc/apt/keyrings/docker.asc
EOF
  install -o root -g root -m 0644 "$scratch/docker.sources" /etc/apt/sources.list.d/docker.sources
  apt-get update
  apt-get install -y --no-install-recommends docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  systemctl enable --now docker.service
  require_host_firewall

  cat > "$scratch/auto-upgrades" <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
EOF
  install -o root -g root -m 0644 "$scratch/auto-upgrades" /etc/apt/apt.conf.d/20auto-upgrades
  systemctl enable --now apt-daily.timer apt-daily-upgrade.timer

  if ! printf '%s  %s\n' "$cosign_sha" /usr/local/bin/cosign | sha256sum --check --status; then
    download "https://github.com/sigstore/cosign/releases/download/$cosign_version/cosign-linux-amd64" "$scratch/cosign"
    printf '%s  %s\n' "$cosign_sha" "$scratch/cosign" | sha256sum --check --status || fail 'Cosign checksum verification failed.'
    install -o root -g root -m 0755 "$scratch/cosign" /usr/local/bin/cosign
  fi

  ssh_config=/etc/ssh/sshd_config.d/00-open-online-forums.conf
  if [[ -f $ssh_config ]]; then cp -p -- "$ssh_config" "$scratch/previous-sshd"; fi
  cat > "$scratch/sshd" <<'EOF'
PubkeyAuthentication yes
PasswordAuthentication no
KbdInteractiveAuthentication no
AuthenticationMethods publickey
EOF
  install -o root -g root -m 0644 "$scratch/sshd" "$ssh_config"
  if ! sshd -t || ! effective=$(sshd -T) ||
     [[ $'\n'$effective$'\n' != *$'\nauthenticationmethods publickey\n'* ]] || ! systemctl reload ssh.service; then
    if [[ -f $scratch/previous-sshd ]]; then
      install -o root -g root -m 0644 "$scratch/previous-sshd" "$ssh_config"
    else
      rm -f -- "$ssh_config"
    fi
    fail 'SSH configuration validation or reload failed. The previous configuration was restored.'
  fi

  install -d -o root -g root -m 0755 "$deploy_dir"
  install -d -o 1000 -g 1000 -m 0700 "$state_dir/appview" "$state_dir/mail"
  HOME=$state_dir timeout --kill-after=5s 60s /usr/local/bin/cosign initialize --mirror https://sigstore.github.io/root-signing
  APP_IMAGE=ghcr.io/bycelium/openonlineforum@sha256:0000000000000000000000000000000000000000000000000000000000000000 \
    SITE_HOST="$site_host" FORUM_CONFIG_SOURCE="$config_file" docker compose --project-name open-online-forums \
    --project-directory "$deploy_dir" --env-file /dev/null --file "$script_dir/compose.yaml" config --quiet
  install -o root -g root -m 0755 "$script_dir/deploy.sh" "$deploy_dir/deploy.sh"
  install -o root -g root -m 0644 "$script_dir/compose.yaml" "$deploy_dir/compose.yaml"
  if ! cmp -s "$script_dir/Caddyfile" "$deploy_dir/Caddyfile"; then
    install -o root -g root -m 0644 "$script_dir/Caddyfile" "$deploy_dir/Caddyfile"
  fi
  install -o root -g root -m 0644 "$script_dir/$unit.service" "$script_dir/$unit.timer" /etc/systemd/system/
  systemctl daemon-reload
  if [[ $candidate != "$config_file" ]]; then
    next_env=$(mktemp "$config_dir/.env.next.XXXXXXXX")
    install -o 1000 -g 1000 -m 0400 -- "$candidate" "$next_env"
    mv -fT -- "$next_env" "$config_file"
  fi
  config_digest=$(
    {
      sha256sum "$deploy_dir/compose.yaml" "$deploy_dir/Caddyfile"
      stat -c '%d:%i:%y' "$config_file"
    } | sha256sum
  )
  config_digest=${config_digest%% *}
  if [[ -f $state_dir/releases && ( ! -f $state_dir/config.sha256 || $(<"$state_dir/config.sha256") != "$config_digest" ) ]] &&
     ! HOME=$state_dir deploy_locked "$deploy_dir" "$config_file" "$state_dir" refresh; then
    fail 'Host refresh failed. Check the deployment service before retrying setup.'
  fi
  printf '%s\n' "$config_digest" > "$state_dir/config.sha256"
  exec {lock_fd}>&-
  systemctl enable --now "$unit.timer"
  timer_paused=false
  systemctl start --no-block "$unit.service"
  printf '%s outcome=installed commit=%s\n' "$(date -u +%FT%TZ)" "$commit" >> "$state_dir/setup"
  printf 'Host setup recorded for commit %s.\n' "$commit"
)

setup_over_ssh() {
  local target=$1 repo commit changes remote_directory
  local -a files=(infra/setup.sh infra/deploy.sh infra/Caddyfile infra/compose.yaml "infra/$unit.service" "infra/$unit.timer")
  local -a ssh_args=(-o PreferredAuthentications=publickey)

  repo=$(git -C "$script_dir" rev-parse --show-toplevel)
  commit=$(git -C "$repo" rev-parse --verify HEAD)
  [[ $commit =~ ^[0-9a-f]{40}$ ]] || fail 'Expected a Git commit SHA.'
  changes=$(git -C "$repo" status --porcelain -- "${files[@]}")
  [[ -z $changes ]] || fail 'Commit the host setup files in the trusted checkout before running setup.'
  remote_directory=$(git -C "$repo" archive "$commit" "${files[@]}" |
    ssh "${ssh_args[@]}" -- "$target" 'umask 077
      directory=$(mktemp -d /tmp/open-online-forums-setup.XXXXXXXXXX) || exit 1
      if tar -xf - -C "$directory"; then
        printf "%s\n" "$directory"
      else
        rm -rf -- "$directory"
        exit 1
      fi')
  [[ $remote_directory =~ ^/tmp/open-online-forums-setup\.[a-zA-Z0-9]{10}$ ]] || fail 'Could not identify the remote setup directory.'
  ssh -t "${ssh_args[@]}" -- "$target" "sudo -- /bin/bash '$remote_directory/infra/setup.sh' --install-host '$commit';
    result=\$?; rm -rf -- '$remote_directory'; exit \"\$result\""
}

if [[ ${BASH_SOURCE[0]} == "$0" ]]; then
  case $#:${1:-} in
    1:-h|1:--help) usage ;;
    1:--local) setup_local "$script_dir/../.env" ;;
    2:--install-host) install_host "$2" ;;
    *:|*:-*) usage >&2; exit 2 ;;
    1:*) setup_over_ssh "$1" ;;
    *) usage >&2; exit 2 ;;
  esac
fi
