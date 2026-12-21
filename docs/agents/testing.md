# Testing

For behavior changes, follow red, green, refactor. Start with a failing test for the agreed behavior, make it pass, then simplify the implementation. Run the relevant test at each stage and rerun all affected journeys afterward.

Keep one fast test per shipped journey in `tests/journeys/<journey>.test.ts` using the journey folder name. Cover the ordinary successful path by calling use cases directly with an account as needed and a fresh in-memory repository. Put focused tests for additional rules, edge cases, and failures in `tests/use_cases/`. Reuse shared setup in small typed fixtures. In journey and focused use-case tests, descriptive `given…()`, `when…()`, and `then…()` calls can express the starting conditions, action, and observable outcomes. Exercise in-memory repository behavior through these product outcomes.

In browser tests, control event ordering or hold network responses to expose races. Avoid fixed sleeps and weakening assertions to make timing-sensitive tests pass. For in-memory demo tests that need a fresh store on repeat runs, point browser pages and API requests at the same per-test demo URL from `tests/ui/isolated_demo.ts`. Hosted and end-to-end tests use their own fixtures.

Journey and use-case tests, HTTP and UI tests, screenshot capture, and the default development and preview servers use in-memory application persistence.

| Suite | Coverage |
| --- | --- |
| `tests/adapters/http/` | HTTP status codes, responses, authorization, and routes using Playwright requests. |
| `tests/adapters/authentication/atproto/` | OAuth SDK behavior with fake handle resolution and provider transport. |
| `tests/adapters/persistence/atproto/` | Fast PDS interaction tests with fake XRPC, AppView storage tests with real SQLite, and `.integration.ts` tests with the real PDS. |

Keep the local PDS fixture and its dependencies under `tests/adapters/persistence/atproto/fixtures/`. Share it across opt-in development, real persistence tests, and the end-to-end suite.

Use the [contributor guide](../../CONTRIBUTING.md) for project commands. For interactions, follow the [frontend guide](frontend.md). See [walkthroughs](walkthroughs.md) for authored browser journeys and screenshots.
