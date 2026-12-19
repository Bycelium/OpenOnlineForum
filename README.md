# Open Online Forums

Have an idea for a talk? Share it with other researchers before anyone sets a conference date. Anyone can start a permanent forum on a research topic. Authors publish proposals directly for anyone to read.

The local demo covers forums, talk proposals, and public links. For future online editions, participants could indicate their interests and availability. Organizers would publish time slots, and authors would choose when to present.

## [Browse](docs/use_cases/browse_forums.md) and [create forums](docs/use_cases/create_forum.md)

Find a forum about your research topic or start one.

![The forum directory lists two example forums and a Create a forum action.](docs/journeys/share_a_talk_idea_with_other_researchers/images/browse_forums.png)

## [Browse sessions](docs/use_cases/browse_proposals.md)

Scan published proposals, sort them by date, and open a talk in place.

![A forum lists three talks in publication order above the Propose a session action.](docs/journeys/share_a_talk_idea_with_other_researchers/images/browse_sessions.png)

## [Share a talk](docs/use_cases/share_proposal.md)

Copy a public link so anyone can read the talk in its forum.

![A public talk proposal about credit for replication shows Copy link in its Share menu.](docs/journeys/share_a_talk_idea_with_other_researchers/images/read_proposal.png)

[Read the full walkthrough](docs/journeys/share_a_talk_idea_with_other_researchers/README.md)

See the [project vision](docs/vision.md) and [roadmap](docs/roadmap.md).

## Run the demo

Install Node.js 24 or newer and pnpm, then start the development server.

```sh
pnpm install
pnpm dev
```

Open [the local demo](http://127.0.0.1:5173/).

The demo simulates ATproto sign-in. Select **Sign in** or start an action that requires an account, then choose an account under **Demo accounts** on the sign-in page.

The demo starts with two public forums. **Mapping the Ocean Floor** has three example talks. **Urban Bird Ecology** starts with an empty session list so you can try proposing its first talk. The server holds changes in memory and resets to those examples when it restarts. Links are reachable while that local server is running. To try the built app, run `pnpm build` and `pnpm preview`, then open `http://127.0.0.1:4173/`. The preview uses its own in-memory server instance.

## Verify the application

```sh
pnpm test
pnpm check
pnpm build
```

`pnpm test` runs fast journey tests that call use cases directly with a fresh in-memory repository and supply identity as needed. They run without the demo, network, or server.

Install Playwright’s Chromium once with `pnpm exec playwright install chromium`, then run `pnpm test:e2e`. Playwright starts the demo on port 5174 with isolated in-memory state and exercises signing in, signing out, and copying a public link in the same browser.

Run `pnpm docs:screenshots` to refresh the journey images.

The [product documentation](docs/README.md) includes journeys, use cases, domain rules, and templates. The earlier prototype is documented in the [historical walkthrough](https://github.com/Bycelium/OpenOnlineForum/blob/885cd69/README.md).
