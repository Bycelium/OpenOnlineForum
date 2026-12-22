#!/bin/bash
set -euo pipefail

readonly source_url=https://github.com/Bycelium/OpenOnlineForum.git
readonly source_ref=refs/heads/main
readonly image_repository=ghcr.io/bycelium/openonlineforum
readonly workflow_identity=https://github.com/Bycelium/OpenOnlineForum/.github/workflows/ci.yml@refs/heads/main
readonly workflow_issuer=https://token.actions.githubusercontent.com
readonly commit_pattern='^[a-f0-9]{40}$'
readonly digest_pattern='^sha256:[a-f0-9]{64}$'

audit() {
  printf '%s outcome=%s commit=%s digest=%s\n' "$(date -u +%FT%TZ)" "$1" "${2:--}" "${3:--}"
}

read_site_host() {
  local site_host
  site_host=$(awk '
    /^[[:space:]]*SITE_HOST[[:space:]]*=/ {
      sub(/^[^=]+=[[:space:]]*/, "")
      sub(/[[:space:]]*(#.*)?$/, "")
      value = $0
      count++
    }
    END { if (count == 1) print value; else exit 1 }
  ' "$1") || return 1
  case $site_host in
    \'*\'|\"*\") site_host=${site_host:1:${#site_host}-2} ;;
  esac
  [[ $site_host =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$ ]] || return 1
  printf '%s\n' "$site_host"
}

compose() {
  local digest=$1
  shift
  APP_IMAGE="$image_repository@$digest" SITE_HOST="$site_host" FORUM_CONFIG_SOURCE="$config_file" \
    timeout --kill-after=5s 120s docker compose \
    --project-name open-online-forums --project-directory "$deploy_dir" \
    --env-file /dev/null --file "$deploy_dir/compose.yaml" "$@"
}

read_release_line() {
  local line=$1 extra
  local -n commit_result=$2 digest_result=$3
  [[ $line != *$'\n'* ]] && read -r commit_result digest_result extra <<< "$line" &&
    [[ $commit_result =~ $commit_pattern && $digest_result =~ $digest_pattern && -z $extra ]]
}

read_release() {
  local file=$1
  [[ ! -e $file ]] || read_release_line "$(<"$file")" "$2" "$3"
}

read_releases() {
  local -a saved=()
  [[ -e $state_dir/releases ]] || return 0
  mapfile -t saved < "$state_dir/releases" &&
    (( ${#saved[@]} == 1 || ${#saved[@]} == 2 )) &&
    read_release_line "${saved[0]}" current_commit current_digest &&
    { (( ${#saved[@]} == 1 )) || read_release_line "${saved[1]}" previous_commit previous_digest; }
}

write_release() {
  local file=$1 temporary
  shift
  temporary=$(mktemp "$state_dir/release.XXXXXXXX") || return 1
  if printf '%s %s\n' "$@" > "$temporary" && mv -fT -- "$temporary" "$file"; then
    return 0
  fi
  rm -f -- "$temporary"
  return 1
}

get_https() {
  curl --disable --silent --fail --noproxy '*' --proto '=https' \
    --resolve "$site_host:443:127.0.0.1" --connect-timeout 2 --max-time 5 \
    "https://$site_host$1"
}

healthy() {
  get_https /api/healthz | jq -e '. == {"ok":true}' >/dev/null 2>&1 &&
    get_https /api/forums | jq -e 'type == "array"' >/dev/null 2>&1
}

start_release() {
  local digest=$1 attempt
  shift
  compose "$digest" up -d --no-build --pull missing "$@" >/dev/null 2>&1 || return 1
  for ((attempt = 1; attempt <= 12; attempt++)); do
    if healthy; then return 0; fi
    if ((attempt < 12)); then sleep 4; fi
  done
  return 1
}

remove_image() {
  timeout --kill-after=5s 15s docker image rm "$image_repository@$1" >/dev/null 2>&1 || true
}

restore_release() {
  local current_commit=$1 current_digest=$2 failed_commit=$3 failed_digest=$4
  if [[ -n $current_digest ]]; then
    if ! start_release "$current_digest"; then
      audit rollback_unhealthy "$current_commit" "$current_digest"
      return 1
    fi
    audit restored "$current_commit" "$current_digest"
  elif ! compose "$failed_digest" rm --stop --force app >/dev/null 2>&1; then
    audit failed_release_cleanup_pending "$failed_commit" "$failed_digest"
    return 1
  fi

  if ! write_release "$state_dir/rejected" "$failed_commit" "$failed_digest" ||
    ! rm -f -- "$state_dir/pending"; then
    audit state_write_failed "$failed_commit" "$failed_digest"
    return 1
  fi
  if [[ $failed_digest != "$current_digest" && $failed_digest != "$previous_digest" ]]; then
    remove_image "$failed_digest"
  fi
}

activate_release() {
  local commit=$1 digest=$2
  local -a keep=()
  if [[ -n $current_commit ]]; then keep=("$current_commit" "$current_digest"); fi
  if ! write_release "$state_dir/pending" "$commit" "$digest"; then
    audit state_write_failed "$commit" "$digest"
    return 1
  fi
  audit activating "$commit" "$digest"
  if start_release "$digest" && write_release "$state_dir/releases" "$commit" "$digest" "${keep[@]}"; then
    rm -f -- "$state_dir/pending"
    audit deployed "$commit" "$digest"
    if [[ -n $previous_digest && $previous_digest != "$current_digest" && $previous_digest != "$digest" ]]; then
      remove_image "$previous_digest"
    fi
    return 0
  fi
  audit release_failed "$commit" "$digest"
  restore_release "$current_commit" "$current_digest" "$commit" "$digest" || return 1
  return 1
}

deploy() (
  local state_dir=$3 lock_fd
  umask 077
  if ! command -v flock >/dev/null; then
    audit missing_flock
    return 1
  fi
  install -d -m 0700 -- "$state_dir"
  exec {lock_fd}>"$state_dir/deploy.lock"
  if flock -n "$lock_fd"; then
    deploy_locked "$@"
  else
    audit locked
    [[ ${4:-watch} != refresh ]]
  fi
)

deploy_locked() {
  local deploy_dir=$1 config_file=$2 state_dir=$3 mode=${4:-watch}
  local current_commit='' current_digest='' pending_commit='' pending_digest=''
  local previous_commit='' previous_digest=''
  local rejected_commit='' rejected_digest='' tool site_host ref commit digest
  local current_status=0
  for tool in git docker cosign curl jq timeout; do
    if ! command -v "$tool" >/dev/null; then
      audit "missing_$tool"
      return 1
    fi
  done
  if ! read_releases ||
    ! read_release "$state_dir/pending" pending_commit pending_digest ||
    ! read_release "$state_dir/rejected" rejected_commit rejected_digest; then
    audit invalid_state
    return 1
  fi

  local validation_digest=sha256:0000000000000000000000000000000000000000000000000000000000000000
  if ! site_host=$(read_site_host "$config_file" 2>/dev/null) ||
    ! compose "${current_digest:-$validation_digest}" config --quiet >/dev/null 2>&1; then
    audit invalid_compose_config
    return 1
  fi

  if [[ -n $pending_commit ]]; then
    if [[ $pending_commit == "$current_commit" && $pending_digest == "$current_digest" ]]; then
      rm -f -- "$state_dir/pending"
    else
      audit interrupted "$pending_commit" "$pending_digest"
      restore_release "$current_commit" "$current_digest" "$pending_commit" "$pending_digest" || return 1
      rejected_commit=$pending_commit
      rejected_digest=$pending_digest
    fi
  fi

  case $mode in
    rollback)
      if [[ -z $previous_commit ]]; then
        audit no_previous_release "$current_commit" "$current_digest"
        return 1
      fi
      if ! write_release "$state_dir/rejected" "$current_commit" "$current_digest"; then
        audit state_write_failed "$current_commit" "$current_digest"
        return 1
      fi
      audit rollback_requested "$previous_commit" "$previous_digest"
      activate_release "$previous_commit" "$previous_digest"
      return
      ;;
    refresh)
      if [[ -z $current_commit ]]; then
        audit no_current_release
        return 1
      fi
      if start_release "$current_digest" --force-recreate; then
        audit refreshed "$current_commit" "$current_digest"
        return 0
      fi
      audit refresh_unhealthy "$current_commit" "$current_digest"
      return 1
      ;;
  esac

  if [[ -n $current_commit ]] && ! healthy; then
    if start_release "$current_digest"; then
      audit resumed "$current_commit" "$current_digest"
    else
      audit current_unhealthy "$current_commit" "$current_digest"
      current_status=1
    fi
  fi

  if ! ref=$(timeout --kill-after=5s 25s git ls-remote --exit-code "$source_url" "$source_ref" 2>/dev/null); then
    audit branch_unavailable "$current_commit" "$current_digest"
    return "$current_status"
  fi
  commit=${ref%%$'\t'*}
  if [[ ! $commit =~ $commit_pattern || $ref != "$commit"$'\t'"$source_ref" ]]; then
    audit invalid_branch_response
    return 1
  fi
  if [[ $commit == "$current_commit" ]]; then
    audit current "$current_commit" "$current_digest"
    return "$current_status"
  fi
  if [[ $commit == "$rejected_commit" ]]; then
    audit rejected "$rejected_commit" "$rejected_digest"
    return "$current_status"
  fi

  if ! digest=$(timeout --kill-after=5s 30s docker buildx imagetools inspect \
    --format '{{.Manifest.Digest}}' "$image_repository:sha-$commit" 2>/dev/null); then
    audit image_unavailable "$commit"
    return "$current_status"
  fi
  if [[ ! $digest =~ $digest_pattern ]]; then
    audit invalid_image_digest "$commit"
    return 1
  fi

  local image="$image_repository@$digest"
  if ! timeout --kill-after=5s 60s cosign verify --certificate-identity "$workflow_identity" \
    --certificate-oidc-issuer "$workflow_issuer" --certificate-github-workflow-sha "$commit" \
    "$image" >/dev/null 2>&1; then
    audit signature_unverified "$commit" "$digest"
    return "$current_status"
  fi
  if ! timeout --kill-after=5s 180s docker pull --platform linux/amd64 "$image" >/dev/null 2>&1; then
    audit pull_failed "$commit" "$digest"
    return 1
  fi
  activate_release "$commit" "$digest"
}

if [[ ${BASH_SOURCE[0]} == "$0" ]]; then
  if (( $# > 1 )) || [[ $# == 1 && $1 != rollback && $1 != refresh ]]; then
    printf 'Usage: %s [rollback|refresh]\n' "$0" >&2
    exit 2
  fi
  export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
  deploy /opt/open-online-forums /etc/open-online-forums/.env /var/lib/open-online-forums "${1:-watch}"
fi
