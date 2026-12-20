# Agent instructions

When starting a journey, read the [vision](docs/vision.md) and [roadmap](docs/roadmap.md) for product direction. Use the current journeys, use cases, and domain rules for shipped behavior. Update the roadmap as decisions change and journeys ship. Record agreed answers in place of resolved questions, link shipped journeys, and keep future ideas separate.

1. Before changing behavior, read the relevant [journeys](docs/journeys/README.md), [use cases](docs/use_cases/README.md), and [domain rules](docs/domain/README.md). Find every journey affected by the change and reuse existing use cases that describe the same action.
2. Clarify consequential product decisions one at a time. Work through the relevant invariants and aggregate boundaries one context at a time. Update the specifications with the agreed behavior before implementing it. Write use cases as Given / When / Then scenarios, including the complete action and its observable outcomes. Start each new product document from its corresponding template and update the relevant index and cross-links.
3. Tell each journey as a narrative and give it a table with Step, Actor, Action, Use case, and Domain columns. Link every step to its canonical use case and all relevant domain documents using relative Markdown links. Reuse the same links when an action repeats.
4. Follow red, green, refactor. Start with a failing test for the agreed behavior, make it pass, then simplify the implementation. Name each folder under `docs/journeys/` for the person’s goal. Put its walkthrough in `README.md`. Use the same folder name for the fast test under `tests/journeys/`, with the pattern `<goal>.test.ts`.
5. Give every domain entry a Lifecycle section. For an entity or value object, explain how it starts and changes and define identity or value equality. For a grouping type, link to the concrete kinds that define those rules.
6. Trace consumers through supported entry points and remove unused code together with its dedicated tests, fixtures, types, and adapters. Verify all affected journeys.
7. Load authoritative aggregates through repository ports for commands. Give queries their own read ports and response types, and keep query operations read-only.
8. Keep one fast test and one authored browser walkthrough per shipped journey. Use in-memory persistence for the fast, HTTP, and UI suites and for the default development and preview servers. Keep the local PDS fixture and its dependencies under `tests/adapters/persistence/atproto/fixtures/`. Share it across opt-in development, real persistence tests, and the end-to-end suite that reuses the browser walkthroughs.

See the [contributor guide](docs/agents/README.md) for how to apply this workflow.
