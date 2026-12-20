# Propose a talk

A researcher wants to publish a talk proposal in an existing forum.

## Publish a talk proposal

- **Given** Alice is signed in and has opened **Rethink Scientific Incentives**, a forum with no editions
- **When** she selects **Propose a session**, enters **Who gets credit for replication?** as the title, enters a plain-text abstract describing how she will compare the ways journals and funders recognize replication work, and selects **Publish proposal**
- **Then** the proposal [opens in the forum’s list](read_proposal.md) at `/rethink-scientific-incentives/who-gets-credit-for-replication`. Alice sees a **Talk** label, her handle, the abstract, the publication date, and a [public link to share](share_proposal.md). In the demo, the application [announces the saved proposal to the newsletter service](notify_forum_subscribers.md). The saved proposal can appear in [the proposed forum digest](notify_forum_subscribers.md#make-a-saved-proposal-eligible-for-the-forum-digest).

## Start a proposal while signed out

- **Given** Charlie is signed out and is viewing **Rethink Scientific Incentives**
- **When** he selects **Propose a session**
- **Then** the [combined sign-in page](sign_in_with_atproto.md#sign-in-after-choosing-a-protected-action) opens directly. Signing in continues to that forum’s proposal form.

## Correct missing proposal details

- **Given** Alice has opened the proposal form
- **When** she enters **Who gets credit for replication?** as the title, leaves the abstract blank, and selects **Publish proposal**
- **Then** the form identifies the required abstract and stays open with her draft title. The title can have up to 160 characters and the plain-text abstract can have up to 4,000 characters.

## Publish another talk with the same title

- **Given** Alice has published **Who gets credit for replication?** in **Rethink Scientific Incentives** and Bob is signed in
- **When** Bob selects **Propose a session**, enters the same title and his own abstract, and selects **Publish proposal**
- **Then** Bob’s talk opens at `/rethink-scientific-incentives/who-gets-credit-for-replication-2` and Alice’s original public link still opens her talk.

## Retry a failed publication

- **Given** Alice has opened the proposal form and the service cannot save the proposal
- **When** she enters **Who gets credit for replication?** and a valid abstract and selects **Publish proposal**
- **Then** she sees an error and can retry with her draft details.

## Keep a talk draft after an account switch

- **Given** Alice filled out the proposal form and the browser has since switched to Bob in another tab
- **When** she selects **Publish proposal**
- **Then** the page explains that the signed-in account changed. Her title and abstract remain in the form so she can switch back to Alice and try again. The forum still has no talk from this submission.

## Related documents

- [Forum](../domain/forum.md)
- [Session](../domain/session.md)
- [Talk](../domain/talk.md)
- [Slug](../domain/slug.md)
- [Account](../domain/account.md)
- [Share a talk idea with other researchers](../journeys/share_a_talk_idea_with_other_researchers/README.md)
- [Subscribe to forum emails journey](../journeys/subscribe_to_forum_emails/README.md)
