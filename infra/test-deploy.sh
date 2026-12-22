#!/bin/bash
set -euo pipefail

script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
test_dir=$(mktemp -d)
trap 'rm -rf -- "$test_dir"' EXIT
mkdir -p -- "$test_dir/bin" "$test_dir/pilot/deploy files"
cd -- "$test_dir/pilot"
# The sentinel would be expanded or printed if passed to Compose as its env file.
# shellcheck disable=SC2016
printf '%s\n' 'SITE_HOST=pilot.example.org' 'LETTERMINT_TOKEN="${UNSET:?private diagnostic sentinel}"' > .env

cat > "$test_dir/bin/double" <<'DOUBLE'
#!/bin/bash
set -euo pipefail
repository=ghcr.io/bycelium/openonlineforum
tool=${0##*/}

case $tool in
  git)
    [[ $* == 'ls-remote --exit-code https://github.com/Bycelium/OpenOnlineForum.git refs/heads/main' ]]
    printf 'poll\n' >> trace
    [[ -s branch ]] || exit 1
    printf '%s\trefs/heads/main\n' "$(<branch)"
    ;;
  docker)
    case $1 in
      buildx)
        [[ $# == 6 && $2 == imagetools && $3 == inspect && $4 == --format &&
          $5 == '{{.Manifest.Digest}}' && $6 == "$repository:sha-$(<branch)" ]]
        printf 'resolve %s\n' "$6" >> trace
        [[ -s registry ]] || exit 1
        cat registry
        ;;
      pull)
        [[ $# == 4 && $2 == --platform && $3 == linux/amd64 && $4 == "$repository@$(<registry)" ]]
        printf 'pull %s\n' "$4" >> trace
        ;;
      compose)
        [[ $2 == --project-name && $3 == open-online-forums && $4 == --project-directory && $5 == "$PWD/deploy files" &&
          $6 == --env-file && $7 == /dev/null && $8 == --file && $9 == "$PWD/deploy files/compose.yaml" ]]
        [[ $FORUM_CONFIG_SOURCE == "$PWD/.env" && $SITE_HOST == "${EXPECTED_SITE_HOST:-pilot.example.org}" ]]
        [[ $APP_IMAGE =~ ^ghcr\.io/bycelium/openonlineforum@sha256:[a-f0-9]{64}$ ]]
        shift 9
        case "$*" in
          'config --quiet') ;;
          'up -d --no-build --pull missing'|'up -d --no-build --pull missing --force-recreate')
            printf '%s %s\n' "$*" "$APP_IMAGE" >> trace
            printf '%s\n' "${APP_IMAGE#*@}" > running
            ;;
          'rm --stop --force app')
            printf 'remove container %s\n' "$APP_IMAGE" >> trace
            rm -f running
            ;;
          *) exit 1 ;;
        esac
        ;;
      image)
        [[ $2 == rm && $3 =~ ^ghcr\.io/bycelium/openonlineforum@sha256:[a-f0-9]{64}$ ]]
        printf 'remove image %s\n' "$3" >> trace
        ;;
      *) exit 1 ;;
    esac
    ;;
  cosign)
    [[ $# == 8 && $1 == verify && $2 == --certificate-identity &&
      $3 == https://github.com/Bycelium/OpenOnlineForum/.github/workflows/ci.yml@refs/heads/main &&
      $4 == --certificate-oidc-issuer && $5 == https://token.actions.githubusercontent.com &&
      $6 == --certificate-github-workflow-sha && $7 == "$(<branch)" && $8 == "$repository@$(<registry)" ]]
    printf 'verify %s %s\n' "$7" "$8" >> trace
    printf 'private diagnostic sentinel\n' >&2
    [[ -s signature && $(<signature) == "$7 $8" ]]
    ;;
  curl)
    host=${EXPECTED_SITE_HOST:-pilot.example.org}
    [[ $* == "--disable --silent --fail --noproxy * --proto =https --resolve $host:443:127.0.0.1 --connect-timeout 2 --max-time 5 https://$host/api/"* ]]
    printf 'probe %s\n' "${!#}" >> trace
    [[ -s running ]] || exit 22
    case ${!#} in
      "https://$host/api/healthz") printf '{"ok":true}\n' ;;
      "https://$host/api/forums")
        if [[ -s unhealthy && $(<running) == "$(<unhealthy)" ]]; then
          printf '{"message":"Storage unavailable"}\n'
        else
          printf '[]\n'
        fi
        ;;
      *) exit 1 ;;
    esac
    ;;
  sleep) [[ $* == 4 ]] ;;
  *) exit 1 ;;
esac
DOUBLE
chmod +x "$test_dir/bin/double"
for tool in git docker cosign curl sleep; do ln -s double "$test_dir/bin/$tool"; done

assert_output() {
  if [[ $(<output) != *"$1"* ]]; then
    printf 'Expected %s in deployment output.\n' "$1" >&2
    cat output >&2
    exit 1
  fi
  [[ $(<output) != *'private diagnostic sentinel'* ]]
}

run_deploy() {
  : > trace
  local expected_status=$1 actual_status=0
  shift
  PATH="$test_dir/bin:$PATH" bash -c '
    source "$1"
    deploy "$PWD/deploy files" "$PWD/.env" "$PWD/state" "${2:-watch}"
  ' deploy-test "$script_dir/deploy.sh" "$@" > output 2>&1 || actual_status=$?
  if [[ $actual_status != "$expected_status" ]]; then
    printf 'Expected exit status %s, got %s.\n' "$expected_status" "$actual_status" >&2
    cat output trace >&2
    exit 1
  fi
}

set_candidate() {
  printf '%s\n' "$1" > branch
  printf '%s\n' "$2" > registry
  printf '%s ghcr.io/bycelium/openonlineforum@%s\n' "$1" "$2" > signature
}

printf -v first_commit '%040d' 1
printf -v second_commit '%040d' 2
printf -v third_commit '%040d' 3
printf -v fourth_commit '%040d' 4
printf -v first_digest 'sha256:%064d' 1
printf -v second_digest 'sha256:%064d' 2
printf -v third_digest 'sha256:%064d' 3
printf -v fourth_digest 'sha256:%064d' 4

# A build in progress and a signature for a different commit cannot start a container.
set_candidate "$first_commit" "$first_digest"
: > registry
run_deploy 0
assert_output "outcome=image_unavailable commit=$first_commit"
[[ $(<trace) != *'verify '* && ! -e running ]]

set_candidate "$first_commit" "$first_digest"
printf '%s ghcr.io/bycelium/openonlineforum@%s\n' "$second_commit" "$first_digest" > signature
run_deploy 0
assert_output "outcome=signature_unverified commit=$first_commit digest=$first_digest"
[[ $(<trace) != *'pull '* && ! -e running ]]

set_candidate "$first_commit" "$first_digest"
run_deploy 0
assert_output "outcome=deployed commit=$first_commit digest=$first_digest"
[[ $(<state/releases) == "$first_commit $first_digest" && $(<running) == "$first_digest" && ! -e state/pending ]]
[[ $(<trace) == *'probe https://pilot.example.org/api/healthz'* &&
  $(<trace) == *'probe https://pilot.example.org/api/forums'* ]]

run_deploy 0
assert_output "outcome=current commit=$first_commit digest=$first_digest"
[[ $(<trace) != *'resolve '* && $(<trace) != *'up -d '* ]]

# Reboot recovery can use the saved release while GitHub is unavailable.
rm running
: > branch
run_deploy 0
assert_output "outcome=resumed commit=$first_commit digest=$first_digest"
assert_output "outcome=branch_unavailable commit=$first_commit"
[[ $(<running) == "$first_digest" ]]

# The health route alone cannot promote a release when the forum directory fails.
set_candidate "$second_commit" "$second_digest"
printf '%s\n' "$second_digest" > unhealthy
run_deploy 1
assert_output "outcome=release_failed commit=$second_commit digest=$second_digest"
assert_output "outcome=restored commit=$first_commit digest=$first_digest"
[[ $(<running) == "$first_digest" && $(<state/releases) == "$first_commit $first_digest" &&
  $(<state/rejected) == "$second_commit $second_digest" && ! -e state/pending ]]
run_deploy 0
assert_output "outcome=rejected commit=$second_commit digest=$second_digest"
[[ $(<trace) != *'up -d '* ]]
rm unhealthy

# An interrupted activation restores the saved release at the next invocation.
set_candidate "$third_commit" "$third_digest"
printf '%s %s\n' "$third_commit" "$third_digest" > state/pending
printf '%s\n' "$third_digest" > running
run_deploy 0
assert_output "outcome=interrupted commit=$third_commit digest=$third_digest"
assert_output "outcome=restored commit=$first_commit digest=$first_digest"
[[ $(<running) == "$first_digest" && ! -e state/pending ]]

# Keep one prior release. Manual rollback suppresses the replaced commit.
set_candidate "$fourth_commit" "$fourth_digest"
run_deploy 0
assert_output "outcome=deployed commit=$fourth_commit digest=$fourth_digest"
[[ $(<state/releases) == "$fourth_commit $fourth_digest"$'\n'"$first_commit $first_digest" &&
  $(<trace) != *"remove image ghcr.io/bycelium/openonlineforum@$first_digest"* ]]
run_deploy 0 rollback
assert_output "outcome=rollback_requested commit=$first_commit digest=$first_digest"
[[ $(<running) == "$first_digest" && $(<state/rejected) == "$fourth_commit $fourth_digest" ]]
run_deploy 0
assert_output "outcome=rejected commit=$fourth_commit digest=$fourth_digest"
[[ $(<trace) != *'up -d '* ]]

run_deploy 0 refresh
assert_output "outcome=refreshed commit=$first_commit digest=$first_digest"
[[ $(<trace) == *'up -d --no-build --pull missing --force-recreate '* && $(<trace) != *'poll'* ]]
# shellcheck disable=SC2016
printf '%s\n' "SITE_HOST='updated.example.org'" 'LETTERMINT_TOKEN="${UNSET:?private diagnostic sentinel}"' > .env
EXPECTED_SITE_HOST=updated.example.org run_deploy 0 refresh
assert_output "outcome=refreshed commit=$first_commit digest=$first_digest"
[[ $(<trace) == *'probe https://updated.example.org/api/healthz'* ]]
printf '%s\n' 'SITE_HOST=private diagnostic sentinel' > .env
run_deploy 1 refresh
assert_output outcome=invalid_compose_config
[[ ! -s trace ]]
printf '%s\n' 'SITE_HOST=pilot.example.org' > .env

# A third healthy release removes only the formerly retained previous image.
set_candidate "$second_commit" "$second_digest"
run_deploy 0
assert_output "outcome=deployed commit=$second_commit digest=$second_digest"
[[ $(<state/releases) == "$second_commit $second_digest"$'\n'"$first_commit $first_digest" &&
  $(<trace) == *"remove image ghcr.io/bycelium/openonlineforum@$fourth_digest"* ]]

(
  flock -n 9
  run_deploy 0
  assert_output outcome=locked
  [[ ! -s trace ]]
  run_deploy 1 refresh
  assert_output outcome=locked
  [[ ! -s trace ]]
) 9>state/deploy.lock

# With no saved release, a failed first activation is removed and held for review.
rm -f -- running state/releases state/rejected
set_candidate "$first_commit" "$first_digest"
printf '%s\n' "$first_digest" > unhealthy
run_deploy 1
assert_output "outcome=release_failed commit=$first_commit digest=$first_digest"
[[ ! -e running && ! -e state/releases && ! -e state/pending && $(<state/rejected) == "$first_commit $first_digest" ]]
[[ $(<trace) == *"remove container ghcr.io/bycelium/openonlineforum@$first_digest"* ]]

printf 'Deployment tests passed.\n'
