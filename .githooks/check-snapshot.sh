check_snapshot() (
  check=$1
  repository=$(git rev-parse --show-toplevel)
  cd "$repository"

  if [ ! -d node_modules ]; then
    printf '%s\n' 'Install the project dependencies with pnpm install before running this hook.' >&2
    exit 1
  fi

  temporary=$(mktemp -d)
  trap 'rm -rf -- "$temporary"' 0
  trap 'exit 1' HUP INT TERM
  temporary=$(cd "$temporary" && pwd -P)
  snapshot=$temporary/worktree
  mkdir "$snapshot"

  if [ "$check" = commit ]; then
    git checkout-index --all --ignore-skip-worktree-bits --prefix="$snapshot/"
  else
    GIT_INDEX_FILE=$temporary/index git read-tree "$2"
    GIT_INDEX_FILE=$temporary/index git checkout-index --all --prefix="$snapshot/"
  fi

  for variable in $(git rev-parse --local-env-vars); do
    unset "$variable"
  done
  cd "$snapshot"

  set -- sh -eu -c '
    check=$1
    installed=$2
    if [ "$check" = push ]; then
      pnpm install --frozen-lockfile --lockfile-only --offline --ignore-scripts --store-dir "$3"
    fi

    # Keep generated caches in the temporary checkout while reusing installed packages.
    mkdir node_modules
    for package in "$installed"/*; do
      [ -e "$package" ] || continue
      ln -s "$package" node_modules/
    done

    export PATH="$installed/.bin:$PATH"
    # Reuse the installed packages without letting pnpm reinstall them before scripts.
    export pnpm_config_verify_deps_before_run=false
    if [ "$check" = push ]; then
      pnpm build
    fi
    pnpm test:coverage
    if [ "$check" = push ]; then
      pnpm test:integration:http
      pnpm test:ui:coverage
    fi
  ' check-snapshot "$check" "$repository/node_modules" "$temporary/store"

  if command -v pnpm >/dev/null 2>&1 && command -v node >/dev/null 2>&1; then
    "$@"
  elif command -v nix >/dev/null 2>&1; then
    nix develop --no-write-lock-file "path:$snapshot" --command "$@"
  else
    printf '%s\n' 'This hook needs Node.js and pnpm, or Nix to enter the project development shell.' >&2
    exit 1
  fi
)
