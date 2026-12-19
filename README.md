# Open Online Forum

Create a forum, publish a session proposal, and share a link that anyone can open while signed out. The local demo runs through this flow with a simulated ATproto account.

## Run the demo

Install Node.js 24 or newer and pnpm, then start the development server.

```sh
pnpm install
pnpm dev
```

Open [the local forum](http://127.0.0.1:5173/) and follow the [Publish and share a proposal journey](docs/journeys/publish_and_share_a_proposal.md).

1. Select **Sign in as Alice** to use Alice’s demo account (`@alice.example.org`).
2. Enter **Forum for Aligned Scientific Incentives** and an optional founding description. Select **Create forum**.
3. Enter **Who gets credit for replication?** as the session title, choose **Workshop**, and write an abstract. For example, “We will compare how journals and funders recognize replication work.” Add speaker credits if you like, then select **Publish proposal**.
4. Select **Copy link** on the published proposal.
5. Open the copied URL in a fresh private browser window on the same machine and keep the same server running. As Bob, stay signed out. Read the proposal and select **Copy link** to copy the same URL again.

The demo simulates ATproto sign-in locally. The server holds forums and proposals in memory, so restarting it clears them. Links are reachable while that local server is running. To try the built app, run `pnpm build` and `pnpm preview`, then open `http://127.0.0.1:4173/`. The preview uses its own in-memory server instance.

## Verify the application

```sh
pnpm test
pnpm check
pnpm build
```

`pnpm test` runs fast journey tests that call use cases directly with a fresh in-memory repository and supply identity as needed. They run without the demo, network, or server.

Install Playwright’s Chromium once with `pnpm exec playwright install chromium`, then run `pnpm test:e2e`. Playwright starts the demo on port 5174 with isolated in-memory state and exercises local sign-in and copying links across separate browser contexts.

The [product documentation](docs/README.md) includes journeys, use cases, domain rules, and templates. The earlier prototype is documented in the [historical walkthrough](https://github.com/Bycelium/OpenOnlineForum/blob/885cd69/README.md).
