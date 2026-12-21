#!/usr/bin/env bash
set -euo pipefail

script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
test_dir=$(mktemp -d)
trap 'rm -rf -- "$test_dir"' EXIT
cd -- "$test_dir"
repo="$PWD/test checkout"
deploy_dir="$repo/infra/.deploy"
mkdir -p "$repo/infra" bin
cp "$script_dir/provision.sh" "$repo/infra/"
cp "$script_dir/../.gitignore" "$repo/"
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
git -C "$repo" init -q --template=
git -C "$repo" add .
git -C "$repo" -c user.name=Test -c user.email=test@example.org commit -qm Fixture

cat > bin/tofu <<'TOFU'
#!/usr/bin/env bash
set -euo pipefail
printf '%s\n' "$2" >> trace
[[ $1 == "-chdir=$PWD/test checkout/infra" && $TF_DATA_DIR == "$PWD/test checkout/infra/.deploy/tofu" &&
   $TF_WORKSPACE == default && $TF_ENCRYPTION == *'key_provider "pbkdf2" "pilot"'* ]]
deploy_dir=${TF_DATA_DIR%/tofu}
case $2 in
  init) [[ $5 == "-backend-config=path=$deploy_dir/terraform.tfstate" ]] ;;
  plan)
    [[ $5 == "-var-file=$deploy_dir/deployment.tfvars" && $6 == "-out=$deploy_dir/plan."*.tfplan ]]
    printf '%s\n' "${6#-out=}" > plan-path
    exit 2
    ;;
  *) exit 1 ;;
esac
TOFU
chmod +x bin/tofu
export PATH="$PWD/bin:$PATH"
export OS_PROJECT_ID=00000000000000000000000000000001 OS_REGION_NAME=GRA11
export OS_TENANT_ID=$OS_PROJECT_ID OS_USERNAME=test OS_PASSWORD=test

run_provision() {
  local expected_status=$1 expected_output=$2 actual_status=0
  shift 2
  : > trace
  printf 'cancel\n' | bash "$repo/infra/provision.sh" "$@" > output 2>&1 || actual_status=$?
  if [[ $actual_status != "$expected_status" || $(<output) != *"$expected_output"* ]]; then
    printf 'Expected status %s and output containing %s, got status %s.\n' \
      "$expected_status" "$expected_output" "$actual_status" >&2
    cat output trace >&2
    exit 1
  fi
}

run_provision 1 'Create infra/.deploy with mode 0700' plan
[[ ! -s trace ]]

mkdir -m 700 "$deploy_dir"
(
  umask 077
  printf 'fixture\n' > "$deploy_dir/deployment.tfvars"
  printf '%s %s\n' "$OS_PROJECT_ID" "$OS_REGION_NAME" > "$deploy_dir/openstack-target"
  printf '%064d\n' 1 > "$deploy_dir/state-passphrase"
  : > "$deploy_dir/arbitrary-private-file"
)
run_provision 0 "OVHcloud project $OS_PROJECT_ID, region $OS_REGION_NAME" plan
[[ $(<trace) == $'init\nplan' && ! -e $(<plan-path) ]]
[[ -z $(git -C "$repo" status --porcelain --untracked-files=all) ]]

run_provision 1 'Apply cancelled.' apply
[[ $(<trace) == $'init\nplan' && ! -e $(<plan-path) && ! -e "$deploy_dir/infrastructure.log" ]]

: > "$repo/infra/uncommitted"
run_provision 1 'Apply from a clean infrastructure checkout' apply
[[ ! -s trace ]]
rm "$repo/infra/uncommitted"

run_provision 1 'plan|apply' plan "$deploy_dir"
[[ ! -s trace ]]

chmod 644 "$deploy_dir/deployment.tfvars"
run_provision 1 'mode 0600 file' plan
[[ ! -s trace ]]
chmod 600 "$deploy_dir/deployment.tfvars"

git -C "$repo" add -f infra/.deploy/arbitrary-private-file
run_provision 1 'Git tracks files at infra/.deploy' plan
[[ ! -s trace ]]
git -C "$repo" rm --cached -q infra/.deploy/arbitrary-private-file

sed -i '\|^/infra/\.deploy/$|d' "$repo/.gitignore"
run_provision 1 'Git must ignore the entire infra/.deploy directory' plan
[[ ! -s trace ]]
git -C "$repo" restore .gitignore

mv -- "$deploy_dir" deployment
ln -s -- "$PWD/deployment" "$deploy_dir"
run_provision 1 'infra/.deploy must be a real directory' plan
[[ ! -s trace ]]
