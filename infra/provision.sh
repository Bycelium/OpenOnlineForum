#!/usr/bin/env bash
set -euo pipefail
umask 077

fail() {
  printf '%s\n' "$*" >&2
  exit 1
}

if [[ $# != 1 || ( $1 != plan && $1 != apply ) ]]; then
  fail "Usage: $0 plan|apply"
fi

operation=$1
repo=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
private_dir="$repo/infra/.deploy"
[[ ! -L $private_dir ]] || fail "infra/.deploy must be a real directory."
[[ -d $private_dir ]] || fail "Create infra/.deploy with mode 0700 and add the private provisioning inputs."
[[ -O $private_dir && $(stat -c '%a' "$private_dir") == 700 ]] ||
  fail "Set infra/.deploy to mode 0700 and run as its owner."

tracked_private_files=$(git -C "$repo" ls-files -- infra/.deploy)
[[ -z $tracked_private_files ]] || fail "Git tracks files at infra/.deploy."
git -C "$repo" check-ignore -q -- infra/.deploy/ ||
  fail "Git must ignore the entire infra/.deploy directory."

for filename in deployment.tfvars openstack-target state-passphrase; do
  file="$private_dir/$filename"
  [[ -f $file && ! -L $file && -O $file && $(stat -c '%a' "$file") == 600 ]] ||
    fail "Create infra/.deploy/$filename as an owned, mode 0600 file."
done

# The target file pins the intended project and region independently of the current shell.
mapfile -t target < "$private_dir/openstack-target"
read -r project region <<< "${target[0]:-}"
[[ ${#target[@]} == 1 && $project =~ ^[0-9a-fA-F]{32}$ && $region =~ ^[A-Z0-9-]+$ ]] ||
  fail "Put the OVHcloud OpenStack project ID and region on one line in openstack-target."
[[ ${OS_PROJECT_ID:-${OS_TENANT_ID:-}} == "$project" &&
   ${OS_TENANT_ID:-$project} == "$project" && ${OS_REGION_NAME:-} == "$region" ]] ||
  fail "Source the OVHcloud OpenRC for the project and region pinned in openstack-target."
[[ -n ${OS_USERNAME:-} && -n ${OS_PASSWORD:-} ]] ||
  fail "Source the OVHcloud OpenRC and enter the OpenStack user's password."
unset OS_CLOUD
export OS_PROJECT_ID="$project" OS_TENANT_ID="$project"

passphrase=$(< "$private_dir/state-passphrase")
[[ $passphrase =~ ^[0-9a-fA-F]{64}$ ]] ||
  fail "Generate state-passphrase with openssl rand -hex 32."
export TF_ENCRYPTION="key_provider \"pbkdf2\" \"pilot\" { passphrase = \"$passphrase\" }"
unset passphrase
export TF_DATA_DIR="$private_dir/tofu"
export TF_WORKSPACE=default

git_sha=$(git -C "$repo" rev-parse --verify HEAD)
verify_checkout() {
  local infra_status
  infra_status=$(git -C "$repo" status --porcelain --untracked-files=all -- infra flake.nix flake.lock .gitignore)
  [[ $(git -C "$repo" rev-parse --verify HEAD) == "$git_sha" && -z $infra_status ]] ||
    fail "Apply from a clean infrastructure checkout at the commit used to generate the plan."
}

if [[ $operation == apply ]]; then
  verify_checkout
fi

printf 'OVHcloud project %s, region %s, checkout %s\n' "$project" "$region" "$git_sha"
tofu -chdir="$repo/infra" init -input=false -lockfile=readonly \
  -backend-config="path=$private_dir/terraform.tfstate"

plan=$(mktemp "$private_dir/plan.XXXXXXXX.tfplan")
trap 'rm -f -- "$plan"' EXIT

plan_status=0
tofu -chdir="$repo/infra" plan -input=false -detailed-exitcode \
  -var-file="$private_dir/deployment.tfvars" -out="$plan" || plan_status=$?
case "$plan_status" in
  0)
    if [[ $operation == apply ]]; then
      tofu -chdir="$repo/infra" output public_ipv4
    fi
    exit 0
    ;;
  2) ;;
  *) exit "$plan_status" ;;
esac

if [[ $operation == plan ]]; then
  exit 0
fi

read -r -p 'Type apply to run this saved plan: ' confirmation
[[ $confirmation == apply ]] || fail "Apply cancelled."
verify_checkout

changes=$(tofu -chdir="$repo/infra" show -json "$plan" | jq -ce '
  if (.format_version | startswith("1.")) then
    [ (.resource_changes // [])[]
      | select(.mode == "managed" and .change.actions != ["no-op"] and .change.actions != ["read"])
      | { address, actions: .change.actions } ]
  else
    error("Unsupported OpenTofu plan format")
  end
')

audit() {
  printf '%s %s %s %s %s\n' "$(date -u +%FT%TZ)" "$git_sha" "$project" "$region" "$*" \
    >> "$private_dir/infrastructure.log"
}

audit apply-started "$changes"
if tofu -chdir="$repo/infra" apply -input=false "$plan"; then
  audit apply-succeeded
else
  apply_status=$?
  audit "apply-failed($apply_status)"
  exit "$apply_status"
fi
