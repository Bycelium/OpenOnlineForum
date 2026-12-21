# Testing

Write one fast test per documented journey in `tests/journeys/<journey>.test.ts` using the journey folder name. Call use cases directly, supply an account as needed, and use a fresh in-memory repository.

Cover the ordinary successful path in its journey test. Put focused tests for additional rules, edge cases, and failures in `tests/use_cases/`. Reuse shared setup in small typed fixtures. Use descriptive `given…()`, `when…()`, and `then…()` calls to set up the initial conditions, perform the action, and assert the observable outcomes of the documented use case. A `given…()` fixture factory can supply the default starting conditions.

Exercise in-memory repository behavior through journey and use-case tests that verify product outcomes.

In browser tests, control event ordering or hold network responses to expose races. Avoid fixed sleeps and weakening assertions to make timing-sensitive tests pass. For tests that create named forums, point browser pages and API requests at the same per-test demo URL from `tests/ui/isolated_demo.ts` so repeat runs start with fresh in-memory state.

Check HTTP status codes, response payloads, authorization, and routes in `tests/adapters/http/` using Playwright requests against the in-memory application. Keep OAuth SDK tests with fake handle resolution and provider transport in `tests/adapters/authentication/atproto/`. In `tests/adapters/persistence/atproto/`, use fast `.test.ts` tests with a fake XRPC transport for adapter behavior. Use `.integration.ts` tests for interoperability with the real PDS. Start that PDS through `tests/adapters/persistence/atproto/fixtures/`, which also owns its dependencies and serves the opt-in demo and end-to-end suite. Fast, HTTP, and UI tests and the default development and preview servers use in-memory persistence.

Run the relevant test in each stage of red, green, refactor and rerun all affected journeys afterward. Use the [contributor guide](../../CONTRIBUTING.md) for the project commands. For interactions, also follow the [frontend guide](frontend.md). See [walkthroughs](walkthroughs.md) for authored browser journeys and screenshots.
