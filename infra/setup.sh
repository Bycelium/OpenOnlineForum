#!/usr/bin/env bash
set +x
set -euo pipefail

readonly unit=open-online-forums-deploy
readonly cosign_version=v3.1.7
readonly cosign_sha=51c91de4d1a42872db0067b48518175e8cb08f6c1d53c21bdc8cb1c552f53afe
script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
readonly script_dir

fail() {
  printf '%s\n' "$*" >&2
  exit 1
}

usage() {
  printf 'Usage: %s SSH_TARGET [--rotate]\n' "$0"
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
  local commit=$1 password_mode=$2 scratch password='' cloud_init_status ssh_config effective lock_fd config_digest
  local deploy_dir=/opt/open-online-forums
  local config_dir=/etc/open-online-forums
  local state_dir=/var/lib/open-online-forums
  local timer_paused=false
  export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
  export DEBIAN_FRONTEND=noninteractive
  unset APP_IMAGE SITE_HOST PDS_URL PDS_DID LEXICON_NAMESPACE PDS_APP_PASSWORD_SOURCE
  [[ $EUID == 0 ]] || fail 'The host installer requires sudo.'
  [[ $commit =~ ^[0-9a-f]{40}$ && $password_mode =~ ^(keep|rotate)$ ]] || fail 'Invalid host installer arguments.'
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
    rm -rf -- "$scratch"
    exit "$status"
  }
  trap cleanup EXIT
  if [[ $password_mode == rotate || ! -e $config_dir/pds-app-password ]]; then
    if ! IFS= read -rs -p 'PDS app password: ' password </dev/tty; then
      fail 'Could not read the PDS app password from the SSH terminal.'
    fi
    printf '\n' >/dev/tty
    [[ -n $password && ${#password} -lt 4096 && $password != [[:space:]]* &&
       $password != *[[:space:]] && $password != *[[:cntrl:]]* ]] || fail 'Supply a nonempty single-line app password.'
    printf '%s\n' "$password" > "$scratch/pds-app-password"
    unset password
  fi

  apt-get update
  apt-get install -y --no-install-recommends bash ca-certificates coreutils curl git jq unattended-upgrades util-linux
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
  install -d -o root -g root -m 0700 "$config_dir" "$state_dir"
  install -d -o 1000 -g 1000 -m 0700 "$state_dir/appview"
  if systemctl is-active --quiet "$unit.timer"; then
    systemctl stop "$unit.timer"
    timer_paused=true
  fi
  exec {lock_fd}>"$state_dir/deploy.lock"
  flock -w 900 "$lock_fd" || fail 'Timed out waiting for the deployment lock.'
  HOME=$state_dir timeout --kill-after=5s 60s /usr/local/bin/cosign initialize --mirror https://sigstore.github.io/root-signing
  install -o root -g root -m 0755 "$script_dir/deploy.sh" "$deploy_dir/deploy.sh"
  install -o root -g root -m 0644 "$script_dir/compose.yaml" "$deploy_dir/compose.yaml"
  if ! cmp -s "$script_dir/Caddyfile" "$deploy_dir/Caddyfile"; then
    install -o root -g root -m 0644 "$script_dir/Caddyfile" "$deploy_dir/Caddyfile"
  fi
  if [[ ! -e $config_dir/pilot.env ]]; then
    cat > "$scratch/pilot.env" <<'EOF'
SITE_HOST=openonlineforums.org
PDS_DID=did:plc:cwzlyxctdcmvn6lim5eq7gr5
PDS_URL=https://scalycap.us-west.host.bsky.network
LEXICON_NAMESPACE=org.openonlineforums
PDS_APP_PASSWORD_SOURCE=/etc/open-online-forums/pds-app-password
EOF
    install -o root -g root -m 0600 "$scratch/pilot.env" "$config_dir/.pilot.env.new"
    mv -fT -- "$config_dir/.pilot.env.new" "$config_dir/pilot.env"
  fi
  APP_IMAGE=ghcr.io/bycelium/openonlineforum@sha256:0000000000000000000000000000000000000000000000000000000000000000 \
    docker compose --project-name open-online-forums --project-directory "$deploy_dir" \
    --env-file "$config_dir/pilot.env" --file "$deploy_dir/compose.yaml" config --quiet
  if [[ -f $scratch/pds-app-password ]]; then
    install -o 1000 -g 1000 -m 0400 "$scratch/pds-app-password" "$config_dir/.pds-app-password.new"
    mv -fT -- "$config_dir/.pds-app-password.new" "$config_dir/pds-app-password"
  fi
  install -o root -g root -m 0644 "$script_dir/$unit.service" "$script_dir/$unit.timer" /etc/systemd/system/
  systemctl daemon-reload
  config_digest=$(
    {
      sha256sum "$deploy_dir/compose.yaml" "$deploy_dir/Caddyfile" "$config_dir/pilot.env"
      stat -c '%d:%i:%y' "$config_dir/pds-app-password"
    } | sha256sum
  )
  config_digest=${config_digest%% *}
  exec {lock_fd}>&-
  if [[ -f $state_dir/releases ]] &&
     [[ -f $scratch/pds-app-password || ! -f $state_dir/config.sha256 || $(<"$state_dir/config.sha256") != "$config_digest" ]]; then
    HOME=$state_dir "$deploy_dir/deploy.sh" refresh
  fi
  printf '%s\n' "$config_digest" > "$state_dir/config.sha256"
  systemctl enable --now "$unit.timer"
  timer_paused=false
  systemctl start --no-block "$unit.service"
  printf '%s outcome=installed commit=%s\n' "$(date -u +%FT%TZ)" "$commit" >> "$state_dir/setup"
  printf 'Host setup recorded for commit %s.\n' "$commit"
)

setup_over_ssh() {
  local target=$1 password_mode=$2 repo commit changes remote_directory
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
  ssh -t "${ssh_args[@]}" -- "$target" "sudo -- /bin/bash '$remote_directory/infra/setup.sh' --install-host '$commit' '$password_mode';
    result=\$?; rm -rf -- '$remote_directory'; exit \"\$result\""
}

case ${1:-} in
  -h|--help) usage ;;
  --install-host)
    [[ $# == 3 ]] || fail 'Invalid host installer arguments.'
    install_host "$2" "$3"
    ;;
  ''|-*) usage >&2; exit 2 ;;
  *)
    if [[ $# == 1 ]]; then
      setup_over_ssh "$1" keep
    elif [[ $# == 2 && $2 == --rotate ]]; then
      setup_over_ssh "$1" rotate
    else
      usage >&2
      exit 2
    fi
    ;;
esac
