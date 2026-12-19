# Contributor guide

## Trace the behavior

Start from the [product documentation](../README.md). A [journey](../journeys/README.md) describes a person's goal and the actions that achieve it. A [use case](../use_cases/README.md) defines one action and its outcomes. The [domain glossary](../domain/README.md) defines terms, business rules, and authority shared by those actions.

Write the journey steps in order in a table with Step, Actor, Action, Use case, and Domain columns. Use one row per action and name who performs it. In each row, link to the canonical use case and each relevant domain document with relative Markdown links. When two actors take the same action or an actor repeats it, use the same links in both rows.

Use `rg` to search for the use case filename, the names of the actions, and relevant domain terms. For example, `rg -l 'propose_session\.md' docs/journeys` finds the journeys that link to the proposal creation use case. Find the matching journey tests by their filenames under `tests/journeys/`, then trace the behavior from its application entry point through the rules and service interfaces it uses. Search for interface names to find their implementations and test callers. Check the current tree for dependencies before saving an implementation change or removing code.

Record an agreed change in the smallest applicable specification. Update the domain when a shared rule or authority changes, the use case when an action or outcome changes, and the journey when a person's goal or sequence changes. Reuse the existing use case when another journey needs the same action. Link to the canonical rule when several documents need it.

When adding a product document, start from the template linked in its index. Add the document to that index and update cross-links in related specifications.

## Implement and verify

Use the journey's base name in `tests/journeys/<journey>.test.ts`. Use fast in-memory journey tests by default. Exercise the user's path through the application's supported entry points and assert visible results. Reserve browser tests for browser-specific behavior. Add focused tests for distinct rules or failures that the journey does not cover. Run the relevant test in each stage of red, green, refactor and rerun the affected journeys afterward.

Keep code with the feature that owns the action. Prefer verb-object names for action files and folders, import directly from the owning module, and keep feature-specific styles with their feature. Enforce domain rules and permissions in the action that applies them. Keep dependencies directed from entry points toward application code and supply service implementations through the application's interfaces. Share code where it has multiple consumers.

For interaction changes, follow the [design guide](design.md) and exercise the affected controls in the browser. Use the project scripts for full verification.

```sh
pnpm check
pnpm test
pnpm build
```
