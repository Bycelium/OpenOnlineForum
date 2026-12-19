# Contributor guide

## Trace the behavior

Start from the [product documentation](../README.md). A journey describes a person’s goal and the actions that achieve it. A use case defines an action and its outcomes. The domain glossary defines terms, business rules, and authority shared by those actions.

Write the journey steps in order in a table with Step, Actor, Action, Use case, and Domain columns. Use one row per action and name who performs it. In each row, link to the canonical use case and each relevant domain document with relative Markdown links. When two actors take the same action or an actor repeats it, use the same links in both rows.

Use `rg` to search for the use case filename, the names of the actions, and relevant domain terms. For example, `rg -l 'propose_session\.md' docs/journeys` finds the journeys that link to the proposal creation use case. Find the matching journey tests by their filenames under `tests/journeys/`, then trace the behavior from its application entry point through the rules and service interfaces it uses. Search for interface names to find their implementations and test callers. Check the current tree for dependencies before saving an implementation change or removing code.

Record an agreed change in the smallest applicable specification. Update the domain when a shared rule or authority changes, the use case when an action or outcome changes, and the journey when a person's goal or sequence changes. Reuse the existing use case when another journey needs the same action. Link to the canonical rule when several documents need it.

When adding a product document, start from the template linked in its index. Add the document to that index and update cross-links in related specifications.

## Implement and verify

Use the journey’s base name in `tests/journeys/<journey>.test.ts`. Fast journey tests call use cases directly, supply identity as needed, and create a fresh in-memory repository per test. They run without the demo, network, or server. Add focused tests for distinct rules or failures that the journey does not cover. Run the relevant test in each stage of red, green, refactor and rerun the affected journeys afterward.

Group actions in verb-object folders under `use_cases/` that mirror the documented use cases. Keep action-specific styles and permission checks with their action, and import directly from the owning module. Keep repository contracts in `ports/` and their implementations in `adapters/`. Entry points supply the repository, and use cases depend on its contract.

Use `app/` for page composition, navigation, and public URLs.

Keep vocabulary such as session format names with its domain concept, independent of React. Reserve `components/` for reusable components with multiple callers. Avoid catch-all `shared/` and `ui/` folders.

Keep demo-only code, including simulated sign-in and demo server setup, outside the main application.

For interaction changes, follow the [design guide](design.md) and exercise the affected controls in the browser. Use the project scripts for full verification.

```sh
pnpm check
pnpm test
pnpm build
```

Install Chromium once with `pnpm exec playwright install chromium`, then run `pnpm test:e2e` for browser-specific behavior. Playwright runs the demo on port 5174 with isolated in-memory state and covers local sign-in and the clipboard across browser contexts.

## Illustrate implemented journeys

Write the walkthrough around the people and their goal. Use the application’s labels so a reader can follow along.

Tag the Playwright test for the successful path `@walkthrough` and give its `.spec.ts` file the same base name as the journey document. Once the page shows the state you want to illustrate, call `await captureWalkthrough(page, 'read_proposal', testInfo)`.

Use stable filenames and add a matching inline Markdown image for every capture, such as `![Bob reads the public proposal](images/<journey>/read_proposal.png)`. Run `pnpm docs:screenshots` to check that the captures and image references match before writing the PNGs. Commit the generated images with the walkthrough. Use `pnpm test:e2e` for browser verification without refreshing the images.

List the implemented journey in the root README with one screenshot as a linked thumbnail, a linked title, and a one-line teaser. Link both the thumbnail and the title to the walkthrough document.
