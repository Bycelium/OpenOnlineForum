# Open Online Forums

Have an idea for a talk? Share it with other researchers before anyone sets a conference date. Anyone can start a permanent forum on a research topic. Authors publish proposals directly for anyone to read.

The local demo covers forums, talk proposals, public links, and email updates. For future online editions, participants could indicate their interests and availability. Organizers would publish time slots, and authors would choose when to present.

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

## [Subscribe to forum emails](docs/use_cases/subscribe_to_forum_emails.md)

Subscribe with an email address to get one email per new talk proposal. Open the exact talk from the email.

![The Demo inbox shows the new talk Rewarding shared research data with a link to open it.](docs/journeys/subscribe_to_forum_emails/images/proposal_email.png)

[Walk through subscribing to forum emails](docs/journeys/subscribe_to_forum_emails/README.md)

See the [project vision](docs/vision.md) and [roadmap](docs/roadmap.md).

## Run the demo

Install Node.js 24 or newer and pnpm, then start the development server.

```sh
pnpm install
pnpm dev
```

Open [the local demo](http://127.0.0.1:5173/).

The demo simulates ATproto sign-in. Select **Sign in** or start an action that requires an account, then choose an account under **Demo accounts** on the sign-in page.

The demo starts with two public forums. **Mapping the Ocean Floor** has three example talks. **Urban Bird Ecology** starts with an empty session list so you can try proposing its first talk. The server holds changes in memory and resets forums, subscriptions, and the inbox when it restarts. Links are reachable while that local server is running. To try the built app, run `pnpm build` and `pnpm preview`, then open `http://127.0.0.1:4173/`. The preview uses its own in-memory server instance.

### Try email updates

1. While signed out, open **Urban Bird Ecology**, select **Subscribe by email**, and subscribe with an example address such as `charlie@example.org`.
2. In another browser profile or private window, sign in as Bob. Open **Urban Bird Ecology** and publish its first talk with **Propose a session**.
3. From the subscription success message in the original browser, open **Demo inbox** and select the talk’s title. Use the message’s **Unsubscribe** link to stop future updates.

The demo captures messages in a private local inbox scoped to the browser profile that started the subscription. **Subscribe by email** is available whether you’re signed in or signed out, and the address belongs to the subscription.

## Verify the application

```sh
pnpm test
pnpm check
pnpm build
```

`pnpm test` runs all fast tests. Use `pnpm test:journeys` to run the successful path for each documented journey. These journey tests call use cases directly with a fresh in-memory repository and run without a browser, server, or network connection. Focused tests in `tests/use_cases/` use `given…()`, `when…()`, and `then…()` calls to cover additional rules, edge cases, and failures.

Run `pnpm test:coverage` to check 100% line, branch, and function coverage for every `.ts` file under `src/`, including adapters. The gate includes files that are not imported by the test suite. Journey and use-case tests exercise in-memory adapters through product behavior.

Install Playwright’s Chromium once with `pnpm exec playwright install chromium`, then use `pnpm test:e2e` for end-to-end (E2E) tests. They start the demo on port 5174 with isolated in-memory state and exercise accounts, public proposal links, subscriptions, and proposal emails through API requests and the UI. Run `pnpm test:e2e:coverage` to generate an informational coverage report for `.tsx` files at `coverage/e2e/index.html`. This report has no coverage threshold.

Run `pnpm docs:screenshots` to refresh the journey images.

The [product documentation](docs/README.md) includes journeys, use cases, domain rules, and templates. The earlier prototype is documented in the [historical walkthrough](https://github.com/Bycelium/OpenOnlineForum/blob/885cd69/README.md).
