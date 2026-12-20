# Contributing

Use this guide to run the local demo and check a change before sharing. The [product documentation](docs/README.md) describes current behavior. [AGENTS.md](AGENTS.md) sets project requirements, and the [agent guide](docs/agents/README.md) explains implementation conventions.

## Set up the development environment

Use Node.js 24 or newer and pnpm 12.9.0, the version used in CI. If you use Nix, `nix develop` provides Node.js 24 and pnpm. Install the project dependencies once after cloning.

```sh
pnpm install
```

## Run the demo

Start the local app with `pnpm dev` and open [http://127.0.0.1:5173/](http://127.0.0.1:5173/).

```sh
pnpm dev
```

The sign-in page offers ATproto authentication for an existing account and offline **Alice** and **Bob** demo accounts. ATproto sign-in requests only the `atproto` scope and does not write repository records. Each browser profile has one active account at a time. Sign out to switch accounts. All accounts use the same in-memory forums and proposals.

The demo starts with two public forums. **Mapping the Ocean Floor** has three example talks. **Urban Bird Ecology** starts empty so you can try publishing its first talk. Forums, proposals, subscriptions, and captured email messages reset when the server restarts.

To run the built app, build first and then start the preview server at [http://127.0.0.1:4173/](http://127.0.0.1:4173/).

```sh
pnpm build
pnpm preview
```

The preview uses its own in-memory server and shows the same sign-in choices.

### Check email updates locally

The demo asks you to use an example address and does not send real email.

1. While signed out, open **Urban Bird Ecology**, select **Subscribe by email**, and subscribe with `charlie@example.org`.
2. In another browser profile or private window, sign in as Bob, open **Urban Bird Ecology**, and publish its first talk.
3. In the original browser profile, open the API path `http://127.0.0.1:5173/api/demo/inbox`. Follow the returned `proposalPath` to read the talk, then open the returned `unsubscribePath` and confirm on its page.

The inbox endpoint is for local tooling and walkthroughs. Its simulated messages are scoped to the browser profile that started the subscription.

## Make a change

Start with the [product vision](docs/vision.md) and [roadmap](docs/roadmap.md), then read the relevant journey, use case, and domain rules before changing behavior. Record agreed behavior in the smallest applicable specifications. Follow red, green, refactor with the journey test and link each journey step to its use case and domain rules.

The code is grouped by responsibility. `src/domain/` holds product concepts, `src/use_cases/` holds user actions, `src/ports/` defines repository contracts, and `src/adapters/` implements them. `src/app/` connects the application to its entry points. Put a journey's fast test in `tests/journeys/` and focused rule tests in `tests/use_cases/`. Put browser tests in `tests/e2e/`.

When sharing a change, describe the researcher-facing outcome and include relevant specifications, tests, and updated walkthrough screenshots for interface changes.

## Verify your changes

Choose the commands that cover the change. `pnpm build` includes the TypeScript check.

| Task | Command |
| --- | --- |
| TypeScript check | `pnpm check` |
| Documented journey paths | `pnpm test:journeys` |
| All fast tests | `pnpm test` |
| Fast tests with source coverage | `pnpm test:coverage` |
| Build and TypeScript check | `pnpm build` |
| Browser behavior | `pnpm test:e2e` |
| Browser coverage report | `pnpm test:e2e:coverage` |

`pnpm test:coverage` checks 100% line, branch, and function coverage for every `.ts` file under `src/`, including unimported files. Install Playwright Chromium once before browser checks with `pnpm exec playwright install chromium`. End-to-end tests use an isolated server on port 5174. Browser coverage is informational and writes a `.tsx` report to `coverage/e2e/index.html`, uploaded by CI as the `e2e-coverage` artifact.

## Update walkthrough screenshots

Use `pnpm docs:screenshots` to refresh the walkthrough images. Keep the stable filenames and matching Markdown image references described in the [agent guide](docs/agents/README.md#illustrate-implemented-journeys).

## Enable the local Git hooks

Enable the versioned hooks once per clone.

```sh
git config --local core.hooksPath .githooks
```

The pre-commit hook runs `pnpm test:coverage` against staged files and blocks a commit if it fails. The pre-push hook validates the frozen lockfile offline, then runs `pnpm build`, `pnpm test:coverage`, and `pnpm test:e2e:coverage` against each pushed commit tip. It blocks a push if a check fails. Both hooks need installed dependencies and can enter the Nix dev shell when Node.js or pnpm is unavailable. The pre-push hook also needs Playwright Chromium.

GitHub Actions runs the build, fast tests with coverage, and browser coverage tests on pull requests and pushes to `main`.
