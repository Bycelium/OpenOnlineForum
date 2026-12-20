# Contributor guide

## Trace the behavior

Start from the [product documentation](../README.md). A journey describes why a person acts, what goal they want to reach, and what they can observe when they succeed. Name and tell the journey from that motivation and goal. “Edit a session” names an action, so it belongs as a use case and a journey step. A use case defines one action and its observable outcomes in Given / When / Then scenarios. Put the complete action under When, including any form entry and submission. Give failures and recovery paths their own scenarios. The domain glossary defines terms, business rules, and authority shared by those actions.

Write the journey steps in order in a table with Step, Actor, Action, Use case, and Domain columns. Use one row per action and name who performs it. In each row, link to the canonical use case and each relevant domain document with relative Markdown links. When two actors take the same action or an actor repeats it, use the same links in both rows.

Use `rg` to search for the use case filename, the names of the actions, and relevant domain terms. For example, `rg -l 'publish_talk\.md' docs/journeys` finds the journeys that link to the talk publication use case. Use each journey folder name to find its corresponding test under `tests/journeys/`, then trace the behavior from its application entry point through the rules and service interfaces it uses. Search for interface names to find their implementations and test callers. Check the current tree for dependencies before saving an implementation change or removing code.

Record an agreed change in the smallest applicable specification. Update the domain when a shared rule or authority changes, the use case when an action or outcome changes, and the journey when a person's goal or sequence changes. Reuse the existing use case when another journey needs the same action. Link to the canonical rule when several documents need it.

Give each domain entry a Lifecycle section. Describe when the concept comes into existence and what can change. For an entity or value object, state how identity or value equality works. For a grouping type, link to the concrete kinds that define those rules.

When adding a product document, start from the template linked in its index. Add the document to that index and update cross-links in related specifications.

## Implement and verify

The [human contribution guide](../../CONTRIBUTING.md) covers environment setup, local checks, hooks, and CI.

Write one fast test per documented journey in `tests/journeys/<journey>.test.ts` using the journey folder name. Call use cases directly, supply an account as needed, and use a fresh in-memory repository.

Cover the ordinary successful path in its journey test. Put focused tests for additional rules, edge cases, and failures in `tests/use_cases/`. Reuse shared setup in small typed fixtures. Use descriptive `given…()`, `when…()`, and `then…()` calls to set up the initial conditions, perform the action, and assert the observable outcomes of the documented use case. A `given…()` fixture factory can supply the default starting conditions.

Exercise in-memory repository behavior through journey and use-case tests that verify product outcomes.

Load the current authoritative aggregate through a repository port before applying command rules. Repositories enforce invariants when saving concurrent commands. Give query use cases independent read ports and response types suited to each view. Queries can read a projection or compose data from several sources. Keep them read-only and use the authoritative aggregate when a command needs to make a decision.

Check HTTP status codes, response payloads, authorization, and routes in `tests/adapters/http/` using Playwright requests against the in-memory application. Keep OAuth SDK tests with fake handle resolution and provider transport in `tests/adapters/authentication/atproto/`. In `tests/adapters/persistence/atproto/`, use fast `.test.ts` tests with a fake XRPC transport for adapter behavior. Use `.integration.ts` tests for interoperability with the real PDS. Start that PDS through `tests/adapters/persistence/atproto/fixtures/`, which also owns its dependencies and serves the opt-in demo and end-to-end suite. Fast, HTTP, and UI tests and the default development and preview servers use in-memory persistence.

Run the relevant test in each stage of red, green, refactor and rerun all affected journeys afterward.

Group actions in verb-object folders under `use_cases/` that mirror the documented use cases. Keep action-specific styles and permission checks with their action, and import directly from the owning module. Keep repository contracts in `ports/` and their implementations in `adapters/`. Entry points supply the repository, and use cases depend on its contract.

Use `app/` for page composition, navigation, and public URLs.

Keep shared session rules and talk-specific rules with their domain concepts, independent of React. If another session format is agreed, give it its own journey test as its rules emerge. Reserve `components/` for reusable components with multiple callers. Avoid catch-all `shared/` and `ui/` folders.

Keep demo-only code, including simulated sign-in and demo server setup, outside the main application.

For interaction changes, follow the [design guide](design.md) and exercise the affected controls in the browser. Use the project scripts for full verification.

## Illustrate implemented journeys

Give each journey its own folder under `docs/journeys/`. Tell the story in its `README.md` and keep its screenshots in the adjacent `images/` folder. Use the application’s labels so a reader can follow along.

Author each journey walkthrough once as a Playwright test tagged `@walkthrough` and use the journey folder name in `tests/ui/<journey>.spec.ts`. Reuse that walkthrough in the end-to-end suite under `tests/e2e/` with the local PDS fixture. The UI suite and screenshot capture use in-memory persistence. Capture before, action, or result states when they help readers understand where to find a control or how it is used. Once the page shows a useful state, call `await captureWalkthrough(page, 'read_session', testInfo)`.

Use stable filenames and add a matching inline Markdown image for every capture. Give each image descriptive alt text and use a stable filename such as `read_session.png`. Add image references while writing the journey specification. After a new or changed browser walkthrough passes, use the screenshot command in the [human contribution guide](../../CONTRIBUTING.md#update-walkthrough-screenshots), `pnpm docs:screenshots`, to generate the PNGs beside the journey README before reporting the work complete. Inspect each generated image and verify that it matches its reference and depicts the intended state. Remove unused screenshots the generator reports. Commit the generated images with the walkthrough.

In the root README, introduce selected actions with headings that link to their use cases. Follow each heading with a short description of what the reader can do and an inline screenshot reused from the journey. Describe the screen in the alt text. Link to the full walkthrough after the screenshots and keep named people in the walkthrough.
