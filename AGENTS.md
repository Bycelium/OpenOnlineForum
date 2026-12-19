# Agent instructions

1. Before changing behavior, read the relevant [journeys](docs/journeys/README.md), [use cases](docs/use_cases/README.md), and [domain rules](docs/domain/README.md). Find every journey affected by the change and reuse existing use cases that describe the same action.
2. Clarify consequential product decisions one at a time. Update the specifications with the agreed behavior before implementing it. Start each new product document from its corresponding template and update the relevant index and cross-links.
3. Give each journey a table with Step, Actor, Action, Use case, and Domain columns. Link every step to its canonical use case and all relevant domain documents using relative Markdown links. Reuse the same links when an action repeats.
4. Follow red, green, refactor. Start with a failing test for the agreed behavior, make it pass, then simplify the implementation. Give each journey document and its journey test the same base name, such as `publish_and_share_a_proposal.md` and `tests/journeys/publish_and_share_a_proposal.test.ts`.
5. Trace consumers through supported entry points and remove unused code together with its dedicated tests, fixtures, types, and adapters. Verify all affected journeys.

See the [contributor guide](docs/agents/README.md) for how to apply this workflow.
