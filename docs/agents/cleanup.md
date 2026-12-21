# Task cleanup

When local work is finished, everything is pushed, and the PR is expected to merge, clean up locally without waiting for CI.

Note the starting checkout and track task-owned resources. Stop temporary processes and containers and remove temporary files created by the task. Preserve unpushed changes, shared resources, and anything with active dependencies. Clear unused local stack tracking with `gh stack unstack --local` before leaving the branch.

Return the task-controlled checkout to `main` when safe. Remove clean task-owned temporary worktrees from another checkout, then remove the task-owned local branch. Report anything left in place.

GitHub handles remote branch deletion. If CI fails, resume with `gh stack checkout <pr-url>` or `gh pr checkout <pr>` for a standalone PR.
