# Contributor guide

## Trace the behavior

Start from the [product documentation](../README.md). A journey describes a person’s goal and the actions that achieve it. A use case defines an action and its observable outcomes in Given / When / Then scenarios. Put the complete action under When, including any form entry and submission. Give failures and recovery paths their own scenarios. The domain glossary defines terms, business rules, and authority shared by those actions.

Write the journey steps in order in a table with Step, Actor, Action, Use case, and Domain columns. Use one row per action and name who performs it. In each row, link to the canonical use case and each relevant domain document with relative Markdown links. When two actors take the same action or an actor repeats it, use the same links in both rows.

Use `rg` to search for the use case filename, the names of the actions, and relevant domain terms. For example, `rg -l 'propose_talk\.md' docs/journeys` finds the journeys that link to the proposal creation use case. Use each journey folder name to find its corresponding test under `tests/journeys/`, then trace the behavior from its application entry point through the rules and service interfaces it uses. Search for interface names to find their implementations and test callers. Check the current tree for dependencies before saving an implementation change or removing code.

Record an agreed change in the smallest applicable specification. Update the domain when a shared rule or authority changes, the use case when an action or outcome changes, and the journey when a person's goal or sequence changes. Reuse the existing use case when another journey needs the same action. Link to the canonical rule when several documents need it.

Give each domain entry a Lifecycle section. Describe when the concept comes into existence and what can change. For an entity or value object, state how identity or value equality works. For a grouping type, link to the concrete kinds that define those rules.

When adding a product document, start from the template linked in its index. Add the document to that index and update cross-links in related specifications.

## Implement and verify

Write one fast test per documented journey in `tests/journeys/<journey>.test.ts` using the journey folder name. Call use cases directly, supply an account as needed, and use a fresh in-memory repository.

Cover the ordinary successful path in its journey test. Put focused tests for additional rules, edge cases, and failures in `tests/use_cases/`. Reuse shared setup in small typed fixtures. Use descriptive `given…()`, `when…()`, and `then…()` calls to set up the initial conditions, perform the action, and assert the observable outcomes of the documented use case. A `given…()` fixture factory can supply the default starting conditions.

Exercise in-memory repository behavior through journey and use-case tests that verify product outcomes.

Run the relevant test in each stage of red, green, refactor and rerun the affected journeys afterward. Use `pnpm test:journeys` for the journey tests and `pnpm test` for all fast tests.

Group actions in verb-object folders under `use_cases/` that mirror the documented use cases. Keep action-specific styles and permission checks with their action, and import directly from the owning module. Keep repository contracts in `ports/` and their implementations in `adapters/`. Entry points supply the repository, and use cases depend on its contract.

Use `app/` for page composition, navigation, and public URLs.

Keep shared proposal rules and talk-specific rules with their domain concepts, independent of React. If another session format is agreed, give it its own journey test as its rules emerge. Reserve `components/` for reusable components with multiple callers. Avoid catch-all `shared/` and `ui/` folders.

Keep demo-only code, including simulated sign-in and demo server setup, outside the main application.

For interaction changes, follow the [design guide](design.md) and exercise the affected controls in the browser. Use the project scripts for full verification.

```sh
pnpm check
pnpm test
pnpm build
```

Install Chromium once with `pnpm exec playwright install chromium`, then run `pnpm test:e2e` for the end-to-end (E2E) tests. Playwright starts the demo on port 5174 with isolated in-memory state and checks signing in, signing out, and copying a public link through API requests and the UI.

Enable the versioned hooks once per clone with `git config --local core.hooksPath .githooks`. The pre-commit hook runs `pnpm test:coverage` against staged files and blocks the commit on failure. The pre-push hook validates the frozen lockfile offline, then runs `pnpm build` (including type-checking), `pnpm test:coverage`, and `pnpm test:e2e:coverage` against pushed commit tips. It blocks the push if a check fails. Both hooks can enter the Nix dev shell when tools are missing. Pre-commit requires Node 24 and installed dependencies. Pre-push also requires Playwright Chromium.

GitHub Actions runs the build, fast tests with coverage, and E2E tests on pull requests and pushes to `main`. Run `pnpm test:coverage` to check 100% line, branch, and function coverage for every `.ts` file under `src/`, including unimported files. Journey and use-case tests exercise in-memory adapters through product behavior. CI also runs `pnpm test:e2e:coverage` and uploads its informational `.tsx` coverage report from `coverage/e2e/` as the `e2e-coverage` artifact.

## Illustrate implemented journeys

Give each journey its own folder under `docs/journeys/`. Tell the story in its `README.md` and keep its screenshots in the adjacent `images/` folder. Use the application’s labels so a reader can follow along.

Give each journey one Playwright test tagged `@walkthrough` and use the journey folder name in `tests/e2e/<journey>.spec.ts`. Once the page shows the state you want to illustrate, call `await captureWalkthrough(page, 'read_proposal', testInfo)`.

Use stable filenames and add a matching inline Markdown image for every capture, such as `![Charlie reads the public proposal](images/read_proposal.png)`. Run `pnpm docs:screenshots` to check that the captures and image references match before writing the PNGs. Remove any unused screenshots the generator reports. Commit the generated images with the walkthrough. Use `pnpm test:e2e` to run the E2E tests without refreshing the images.

In the root README, introduce selected actions with headings that link to their use cases. Follow each heading with a short description of what the reader can do and an inline screenshot reused from the journey. Describe the screen in the alt text. Link to the full walkthrough after the screenshots and keep named people in the walkthrough.
