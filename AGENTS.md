# Agent instructions

When starting a journey, read the [vision](docs/vision.md) and [roadmap](docs/roadmap.md) for product direction. Keep the roadmap focused on upcoming work and open questions. Record agreed decisions in the relevant specifications, remove completed work from the roadmap, and link shipped journeys in the [journey index](docs/journeys/README.md). Use the current journeys, use cases, and domain rules to understand shipped behavior and verify it against the code and tests.

1. Before changing behavior, read the relevant [journeys](docs/journeys/README.md), [use cases](docs/use_cases/README.md), and [domain rules](docs/domain/README.md). Find every journey affected by the change and reuse existing use cases that describe the same action.
2. Before asking a consequential product question, check existing decisions and pending questions. Present choices as selectable cards and accept answers in cards or free text. A card reply resolves only its own question. If cards are cleared, reissue relevant unanswered choices. Clarify consequential decisions one at a time. Work through the relevant invariants and aggregate boundaries one context at a time. Update the specifications with the agreed behavior before implementing it. Write use cases as Given / When / Then scenarios, including the complete action and its observable outcomes. Start each new product document from its corresponding template and update the relevant index and cross-links.
3. Name a journey for the person’s motivation and goal, and state the observable success. A journey follows the complete path to that goal. A use case names one action on that path. Tell each journey as a narrative and give it a table with Step, Actor, Action, Use case, and Domain columns. Link every step to its canonical use case and all relevant domain documents using relative Markdown links. Reuse the same links when an action repeats.
4. Follow red, green, refactor. Start with a failing test for the agreed behavior, make it pass, then simplify the implementation. Name each folder under `docs/journeys/` for the person’s goal. Put its walkthrough in `README.md`. Use the same folder name for the fast test under `tests/journeys/`, with the pattern `<goal>.test.ts`.
5. Give every domain entry a Lifecycle section. For an entity or value object, explain how it starts and changes and define identity or value equality. For a grouping type, link to the concrete kinds that define those rules.
6. Trace consumers through supported entry points and remove unused code together with its dedicated tests, fixtures, types, and adapters. Verify all affected journeys.
7. Load authoritative aggregates through repository ports for commands. Give queries their own read ports and response types, and keep query operations read-only.
8. Keep one fast test and one authored browser walkthrough per shipped journey. Use in-memory persistence for the fast, HTTP, and UI suites and for the default development and preview servers. Keep the local PDS fixture and its dependencies under `tests/adapters/persistence/atproto/fixtures/`. Share it across opt-in development, real persistence tests, and the end-to-end suite that reuses the browser walkthroughs.
9. After a new or changed browser walkthrough passes, run `pnpm docs:screenshots` before reporting the work complete. Inspect the generated PNGs beside the journey README and verify each image against its Markdown reference.

See the [contributor guide](docs/agents/README.md) for how to apply this workflow.

## Pull requests

Use `gh stack` for pull requests. Prefer one independently reviewable PR. Split larger changes with dependencies into small stacked PRs.

1. Start from an up-to-date `main` and run `gh stack init --base main <branch>` to create and check out the first branch. Commit each layer before running `gh stack add <branch>` for the next dependent layer.
2. Review the branch order and bases with `gh stack view`. When authorized to publish, run `gh stack submit` to push the branches and create or update the PRs. Use `--auto` for noninteractive draft creation and `--auto --open` for noninteractive submission of PRs ready for review.
3. Verify that `Application`, `HTTP and UI`, `ATproto`, and `Infrastructure` pass before merging. Merge through GitHub when authorized and keep direct pushes off `main`. CI skips `Publish hosted image` on PRs. The job runs on protected `main` in the public repository after the CI checks pass.

## Task cleanup

Make cleanup part of every task and repeat it when a pending merge completes.

1. At the start, note the original checkout, existing changes, branches, and worktrees. Track resources you create as you go.
2. Before handing back, stop task-owned temporary processes and containers, remove task-owned temporary files, and remove task-owned temporary worktrees after verifying they are clean. When safe, return to the original checkout or to an up-to-date `main` if the original branch is being retired.
3. Clean up task-owned merged local and remote branches, stale remote-tracking refs, and stale `gh stack` entries with any required authorization. Verify that the merged result includes the changes at each branch’s latest tip, including after a squash merge. Check for open PRs, active stacks, and other dependencies before cleanup. Use a lease matching the verified commit when deleting a remote branch so a later push is preserved.
4. Preserve unmerged work, open PRs, active stacks, and resources that belong to the user, other agents, or shared workflows. Leave resources in place when ownership or changes are uncertain. Verify the final checkout, status, and remaining task resources, and explain anything left in place.
