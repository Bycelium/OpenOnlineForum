# Open Online Forum

Open Online Forum gives researchers a place to start a forum, propose sessions, and share public links to their proposals.

## Journeys

<a href="docs/journeys/publish_and_share_a_proposal.md"><img src="docs/journeys/images/publish_and_share_a_proposal/read_proposal.png" alt="Bob’s signed-out view of Alice’s workshop proposal, Who gets credit for replication?" width="360"></a>

### [Publish and share a proposal](docs/journeys/publish_and_share_a_proposal.md)

Alice sends Bob a workshop proposal he can read while signed out.

## Run the demo

Install Node.js 24 or newer and pnpm, then start the development server.

```sh
pnpm install
pnpm dev
```

Open [the local forum](http://127.0.0.1:5173/).

The demo simulates ATproto sign-in locally. The server holds forums and proposals in memory, so restarting it clears them. Links are reachable while that local server is running. To try the built app, run `pnpm build` and `pnpm preview`, then open `http://127.0.0.1:4173/`. The preview uses its own in-memory server instance.

## Verify the application

```sh
pnpm test
pnpm check
pnpm build
```

`pnpm test` runs fast journey tests that call use cases directly with a fresh in-memory repository and supply identity as needed. They run without the demo, network, or server.

Install Playwright’s Chromium once with `pnpm exec playwright install chromium`, then run `pnpm test:e2e`. Playwright starts the demo on port 5174 with isolated in-memory state and exercises local sign-in and copying links across separate browser contexts.

Run `pnpm docs:screenshots` to refresh the journey images.

The [product documentation](docs/README.md) includes journeys, use cases, domain rules, and templates. The earlier prototype is documented in the [historical walkthrough](https://github.com/Bycelium/OpenOnlineForum/blob/885cd69/README.md).
