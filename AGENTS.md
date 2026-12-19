# Agent instructions

1. Before changing behavior, read the relevant [journeys](docs/journeys/README.md), [use cases](docs/use_cases/README.md), and [domain rules](docs/domain/README.md). Find every journey affected by the change and reuse existing use cases that describe the same action.
2. Clarify consequential product decisions one at a time. Update the specifications with the agreed behavior before implementing it. Write use cases as Given / When / Then scenarios, including the complete action and its observable outcomes. Start each new product document from its corresponding template and update the relevant index and cross-links.
3. Tell each journey as a narrative and give it a table with Step, Actor, Action, Use case, and Domain columns. Link every step to its canonical use case and all relevant domain documents using relative Markdown links. Reuse the same links when an action repeats.
4. Follow red, green, refactor. Start with a failing test for the agreed behavior, make it pass, then simplify the implementation. Name the journey folder for its goal, such as `docs/journeys/share_a_talk_idea_with_other_researchers/`. Put the walkthrough in its `README.md` and use the folder name for the matching test, such as `tests/journeys/share_a_talk_idea_with_other_researchers.test.ts`.
5. Give every domain entry a Lifecycle section. For an entity or value object, explain how it starts and changes and define identity or value equality. For a grouping type, link to the concrete kinds that define those rules.
6. Trace consumers through supported entry points and remove unused code together with its dedicated tests, fixtures, types, and adapters. Verify all affected journeys.

See the [contributor guide](docs/agents/README.md) for how to apply this workflow.
