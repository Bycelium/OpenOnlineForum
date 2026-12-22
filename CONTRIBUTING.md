# Contributing

Use this guide to run the local demo and check a change before sharing. The [product documentation](docs/README.md) describes current behavior. [AGENTS.md](AGENTS.md) sets project requirements, and the [agent guide](docs/agents/README.md) explains implementation conventions.

## Set up the development environment

Use a current Node.js 26 release and pnpm 12.9.0, the version used in CI. If you use Nix, `nix develop` provides Node.js 26 and pnpm. Install the project dependencies once after cloning.

```sh
pnpm install
```

## Run the demo

Start the local app with `pnpm dev` and open [http://127.0.0.1:5173/](http://127.0.0.1:5173/).

```sh
pnpm dev
```

The sign-in page offers ATproto authentication for an existing account and offline **Alice** and **Bob** demo accounts. ATproto sign-in in the default demo requests the `atproto` scope. The demo simulates bookmarks and stores them in memory. Each browser profile has one active account at a time. Sign out to switch accounts. All accounts use the same in-memory forums, sessions, and public interest counts.

The demo starts with two public forums. **Mapping the Ocean Floor** has three example talks. **Urban Bird Ecology** starts empty so you can try publishing its first talk. Forums, sessions, bookmarks, subscriptions, and captured email messages reset when the server restarts.

To preview the local demo, run the command below and open [http://127.0.0.1:4173/](http://127.0.0.1:4173/).

```sh
pnpm preview
```

The command builds the demo into `dist-demo/`, then starts a preview with in-memory data and the same sign-in choices. Run `pnpm build:demo` to build that output by itself.

### Run the demo with a local PDS

Run `pnpm dev:pds` to try real ATproto repository writes. Open the printed app URL and sign in as **Alice** or **Bob**. A single local PDS hosts distinct repositories for Alice, Bob, and the application account `openonlineforums.example.org`. All forum and talk record URIs use the application DID. The forum's `createdBy.did` and the talk's `author.did` credit the person who created them. When Alice or Bob marks interest in another author's talk, the bookmark is written to their own test repository. People who sign in with a real ATproto account can browse locally and use the default demo to try simulated bookmarks.

The [forum](lexicons/org/example/openonlineforums/forum.json), [talk](lexicons/org/example/openonlineforums/talk.json), and [bookmark](lexicons/org/example/openonlineforums/bookmark.json) Lexicons use the provisional `org.example.openonlineforums` namespace. The [persistence adapter](src/adapters/persistence/atproto/index.ts) keeps public query data in an in-process SQLite AppView synchronized from the PDS. This demo uses an in-memory database and discards it on shutdown.

Replace `12345` with the port printed next to **Local ATproto PDS**. This public request needs no credentials. In each record, `uri` identifies the talk and `value.forum` gives the AT URI of its forum.

```sh
curl --fail --silent --show-error \
  'http://127.0.0.1:12345/xrpc/com.atproto.repo.listRecords?repo=openonlineforums.example.org&collection=org.example.openonlineforums.talk'
```

After marking interest as Bob, list records in his test repository. The record’s `value.session` gives the stable AT URI of the talk.

```sh
curl --fail --silent --show-error \
  'http://127.0.0.1:12345/xrpc/com.atproto.repo.listRecords?repo=bob.example.org&collection=org.example.openonlineforums.bookmark'
```

The fixture starts a fresh PDS and local DID directory for each run. Stopping the command discards the fixture data.

The PDS commands install their own pinned dependencies with `pnpm setup:pds`. They use the reference PDS’s native SQLite dependency and require Node.js 26. The package patch binds the PDS and DID directory to loopback. The server uses disposable local accounts and captures simulated email.

### Check email updates locally

The demo captures email for the browser profile that starts the subscription. Use an example address. Startup guidance appears after the local URL in the terminal.

1. While signed out, open **Urban Bird Ecology**, select **Notify me by email**, and subscribe with `charlie@example.org`.
2. In another browser profile or private window, sign in as Bob, open **Urban Bird Ecology**, and publish its first talk.
3. Enter `next-day` in the Vite terminal to advance to the next scheduled delivery.
4. In Charlie’s browser profile, open the local inbox link printed in the terminal. The digest’s `text` and `html` fields contain the talk and unsubscribe links. Open the talk, then visit the footer link and select **Unsubscribe**.
5. Submit the same address in the forum’s signup form. Refresh the inbox and open the rejoin link from the newest message. Select **Confirm rejoin**.

### Check Lettermint preview locally

Follow the [email runbook](infra/email.md#local-preview) to configure a dedicated local token and test delivery. Run `pnpm run setup`, then start `pnpm dev` and open [http://127.0.0.1:5173/](http://127.0.0.1:5173/). Keep credentials out of Git and CI.

## Build the hosted pilot

Run `pnpm build` to type-check and build the hosted browser client into `dist/`. After configuring the hosted server, run `pnpm start` to serve it. The hosted pilot uses ATproto sign-in and reads public forum and session records from its SQLite AppView. `APPVIEW_PATH` selects the writable AppView file and defaults to `./appview.sqlite`. Hosted sign-in asks for collection-scoped permission to create and delete bookmarks during the 12-hour session. The app writes each bookmark to its participant’s repository and keeps a separate local interest index at `${APPVIEW_PATH}.interests`. See the [infrastructure setup](infra/README.md) and [release operations](infra/README.md#release-operations).

The hosted pilot sends forum digests through Lettermint and stores private subscription and delivery records in a separate SQLite database. See the [production mail settings](infra/email.md#prepare-hosted-email).

## Make a change

Start with the [product vision](docs/vision.md) and [roadmap](docs/roadmap.md), then read the relevant journey, use case, and domain rules before changing behavior. Record agreed behavior in the smallest applicable specifications. Follow red, green, refactor with the journey test and link each journey step to its use case and domain rules.

The code is grouped by responsibility. `src/domain/` holds product concepts, `src/use_cases/` holds user actions, `src/ports/` defines repository and query contracts, and `src/adapters/` implements them. `src/app/` connects the application to its entry points. Put a journey's fast test in `tests/journeys/` and focused rule tests in `tests/use_cases/`. Author its browser walkthrough once in `tests/ui/` and reuse it under `tests/e2e/` against the local PDS.

When sharing a change, describe the researcher-facing outcome and include relevant specifications, tests, and updated walkthrough screenshots for interface changes.

## Verify your changes

Choose the commands that cover the change. `pnpm build` includes the TypeScript check.

| Task | Command |
| --- | --- |
| TypeScript check | `pnpm check` |
| Documented journey paths | `pnpm test:journeys` |
| All fast tests | `pnpm test` |
| Fast tests with source coverage | `pnpm test:coverage` |
| Build the hosted client and check TypeScript | `pnpm build` |
| Build the local demo client | `pnpm build:demo` |
| HTTP API with in-memory persistence | `pnpm test:integration:http` |
| Browser behavior with in-memory persistence | `pnpm test:ui` |
| Browser coverage report | `pnpm test:ui:coverage` |
| ATproto persistence adapter against a local PDS | `pnpm test:integration:persistence` |
| Browser journeys against a local PDS | `pnpm test:e2e` |

`pnpm test:coverage` checks 100% line, branch, and function coverage for every `.ts` file under `src/`, including unimported files. Install Playwright Chromium once before browser checks with `pnpm exec playwright install chromium`. Browser coverage is informational and writes an HTML report to `coverage/ui/index.html`. CI uploads it as the `ui-coverage` artifact.

The HTTP integration suite uses Playwright requests with in-memory persistence. The UI suite also builds and exercises the hosted client with in-memory persistence. The persistence integration suite talks directly to the local PDS. The end-to-end suite runs the browser walkthroughs against the app with local PDS persistence and simulated email. The PDS suites start their own disposable fixture.

## Update walkthrough screenshots

Use `pnpm docs:screenshots` to refresh the walkthrough images. Keep the stable filenames and matching Markdown image references described in the [walkthrough guide](docs/agents/walkthroughs.md).

## Enable the local Git hooks

Enable the versioned hooks once per clone.

```sh
git config --local core.hooksPath .githooks
```

The pre-commit hook runs `pnpm test:coverage` against staged files and blocks a commit if it fails. The pre-push hook validates the frozen lockfile offline, then runs `pnpm build`, `pnpm test:coverage`, `pnpm test:integration:http`, and `pnpm test:ui:coverage` against each pushed commit tip. It blocks a push if a check fails. Both hooks need installed application dependencies and can enter the Nix dev shell when Node.js or pnpm is unavailable. The pre-push hook also needs Playwright Chromium.

GitHub Actions runs four independent checks on pull requests and pushes to `main`. The Application check builds the hosted client, the demo client, and the Docker image, and runs the fast tests with coverage. HTTP and UI runs the HTTP integration and UI coverage suites. ATproto runs the persistence integration and browser end-to-end suites against the local PDS. Infrastructure checks the infrastructure configuration, deployment scripts, Compose configuration, and Git history for secrets.
