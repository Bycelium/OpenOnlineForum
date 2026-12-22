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

The sign-in page offers ATproto authentication for an existing account and offline **Alice** and **Bob** demo accounts. ATproto sign-in requests only the `atproto` scope and does not write repository records. Each browser profile has one active account at a time. Sign out to switch accounts. All accounts use the same in-memory forums and sessions.

The demo starts with two public forums. **Mapping the Ocean Floor** has three example talks. **Urban Bird Ecology** starts empty so you can try publishing its first talk. Forums, sessions, subscriptions, and captured email messages reset when the server restarts.

To preview the local demo, run the command below and open [http://127.0.0.1:4173/](http://127.0.0.1:4173/).

```sh
pnpm preview
```

The command builds the demo into `dist-demo/`, then starts a preview with in-memory data and the same sign-in choices. Run `pnpm build:demo` to build that output by itself.

### Run the demo with a local PDS

Run `pnpm dev:pds` to try real ATproto repository writes. Open the printed app URL and sign in as **Alice** or **Bob**. A single local PDS hosts distinct repositories for Alice, Bob, and the application account `openonlineforums.example.org`. All forum and talk record URIs use the application DID. The forum's `createdBy.did` and the talk's `author.did` credit the person who created them.

The [forum Lexicon](lexicons/org/example/openonlineforums/forum.json) and [talk Lexicon](lexicons/org/example/openonlineforums/talk.json) use the provisional `org.example.openonlineforums` namespace. The [persistence adapter](src/adapters/persistence/atproto/index.ts) keeps public query data in an in-process SQLite AppView synchronized from the PDS. This demo uses an in-memory database and discards it on shutdown.

Replace `12345` with the port printed next to **Local ATproto PDS**. This public request needs no credentials. In each record, `uri` identifies the talk and `value.forum` gives the AT URI of its forum.

```sh
curl --fail --silent --show-error \
  'http://127.0.0.1:12345/xrpc/com.atproto.repo.listRecords?repo=openonlineforums.example.org&collection=org.example.openonlineforums.talk'
```

The fixture starts a fresh PDS and local DID directory for each run. Stopping the command discards the fixture data.

The PDS commands install their own pinned dependencies with `pnpm setup:pds`. They use the reference PDS’s native SQLite dependency and require Node.js 26. The package patch binds the PDS and DID directory to loopback. The server uses disposable local accounts and captures simulated email.

### Check email updates locally

The demo captures email for the browser profile that starts the subscription. Use an example address. Startup guidance appears after the local URL in the terminal.

1. While signed out, open **Urban Bird Ecology**, select **Subscribe by email**, and subscribe with `charlie@example.org`.
2. In another browser profile or private window, sign in as Bob, open **Urban Bird Ecology**, and publish its first talk.
3. Enter `next-day` in the Vite terminal to advance to the next scheduled delivery.
4. In Charlie’s browser profile, open the local inbox link printed in the terminal. The digest’s `text` and `html` fields contain the talk and unsubscribe links. Open the talk, then visit the footer link and select **Unsubscribe**.
5. Submit the same address in the forum’s signup form. Refresh the inbox and open the rejoin link from the newest message. Select **Confirm rejoin**.

### Check Lettermint preview locally

Follow the [email setup guide](infra/README.md#email-setup) and run `pnpm run setup`. Start `pnpm dev` from the repository root. With complete mail settings, only `ok@lettermint.dev` goes to Lettermint preview. Other addresses remain captured for their subscribing browser profile. An absent or blank token keeps all mail offline. Incomplete or invalid settings with a token produce a diagnostic and keep the demo offline. The `pnpm preview` server, CI, and the local PDS demo always capture mail offline. Lettermint Preview is the provider’s message viewer.

1. Subscribe to **Urban Bird Ecology** with `ok@lettermint.dev`. In a second browser profile, sign in as Bob and publish a talk in that forum.
2. Enter `next-day` in the Vite terminal to advance to the next 16:00 UTC cutoff. Follow the terminal link to [Lettermint Emails](https://app.lettermint.co/emails) and open the latest message in **Preview** or **Raw**. Viewing content requires **View message content** permission. [Email activity](https://lettermint.co/docs/platform/emails/activity)
3. Keep the server running. Copy the app footer's **Unsubscribe** link from the message and open it on the demo machine. Confirm, then subscribe again with `ok@lettermint.dev`. The rejoin message is sent immediately. Open the terminal link to Lettermint Emails for the rejoin message, then open its link on the demo machine and select **Confirm rejoin**.
4. Use Vite's `h` for help and `q` to quit. Stopping the demo clears its in-memory state.

The local loopback footer links exercise the app. [Hosted email verification](infra/README.md#verify-hosted-email-after-deploying) covers the public one-click action. Lettermint acceptance confirms handoff. Check activity for delivery and any terminal diagnostic for provider errors. For a rejection, check the Live project token, verified sender domain, route slugs and types, and account verification. After changing `.env`, restart `pnpm dev` and repeat the walkthrough. Keep credentials out of Git and CI. [Test addresses](https://lettermint.co/docs/platform/emails/sending-test-emails)

## Build the hosted pilot

Run `pnpm build` to type-check and build the hosted browser client into `dist/`. After configuring the hosted server, run `pnpm start` to serve it. The hosted pilot uses ATproto sign-in and persistent public records. `APPVIEW_PATH` selects the writable SQLite file and defaults to `./appview.sqlite`. See the [deployment guide](infra/README.md) for infrastructure setup and release operations.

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
