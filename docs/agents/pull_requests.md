# Pull requests

Use `gh stack` for pull requests. Prefer one independently reviewable PR. Split larger changes with dependencies into small stacked PRs.

## Prepare and submit

1. For a new stack, start from an up-to-date `main` and run `gh stack init --base main <branch>`. Commit each layer before adding the next with `gh stack add <branch>`. For an existing PR, continue on its branch. Check the branch order and bases with `gh stack view`.
2. When authorized to publish, check the publication scope before running `gh stack submit`. It pushes all active branches and creates or updates their PRs. Use `--auto` to create drafts noninteractively or `--auto --open` to submit ready PRs. The `--open` flag also marks existing PRs ready for review.

## Merge

Ready for review and permission to merge are separate decisions. Keep direct pushes off `main`. Before GitHub merges a PR into `main`, the branch must be up to date with `main` and `Application`, `HTTP and UI`, `ATproto`, and `Infrastructure` must pass.

1. When authorized to merge, verify the target repository, PR, and base branch. To land changes on `main`, confirm that the PR targets `main`, especially for stacked PRs.
2. Run `gh pr merge <pr> --auto --squash`. Add `--match-head-commit <reviewed-sha>` when the merge must use an already reviewed revision.
3. Confirm that the PR merged or that auto-merge is enabled. If it is pending, hand off the PR link and state unless the user asks you to monitor CI or rollout. If blocked, report the PR link and blocker. Follow [task cleanup](cleanup.md) when local work is finished.

CI skips `Publish hosted image` on PRs. The job runs on protected `main` in the public repository after the CI checks pass. See [release operations](../../infra/README.md#release-operations) for the VM rollout.
