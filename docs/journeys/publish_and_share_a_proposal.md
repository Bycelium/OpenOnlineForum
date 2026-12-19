# Publish and share a proposal

Alice wants to bring researchers together to talk about who gets credit when a study is replicated. She starts a forum for that conversation, writes a workshop proposal, and invites Bob to take a look.

## Walkthrough

To follow along, [start the local demo](../../README.md#run-the-demo) and open it while signed out.

### Alice signs in

Alice opens the home page and selects **Sign in as Alice**. The demo signs her in as `@alice.example.org`, the handle Bob will see on her proposal.

![The signed-out landing page shows the Sign in as Alice button below Start a scientific forum.](images/publish_and_share_a_proposal/sign_in.png)

### Alice starts a forum

Alice wants the conversation about research incentives to continue after the workshop. In **Forum name**, she enters **Forum to Rethink Scientific Incentives**. Under **Founding description (optional)** she writes, “A place to discuss how incentives shape scientific research.” Then she selects **Create forum**.

![The forum creation form filled in with the Forum to Rethink Scientific Incentives and its founding description.](images/publish_and_share_a_proposal/create_forum.png)

### Alice proposes a workshop

Alice enters **Who gets credit for replication?** in **Session title**. She chooses **Workshop** under **Format** so participants can compare examples from their own work. Under **Abstract** she writes, “We will compare how journals and funders recognize replication work.” She enters “Alice Nguyen and Mina Jones” in **Speaker credits (optional)** and selects **Publish proposal**.

![The proposal form with Workshop selected and the session title, abstract, and speaker credits filled in.](images/publish_and_share_a_proposal/propose_session.png)

On the published proposal, Alice selects **Copy link**. She sends the address to Bob and asks what he would add to the discussion.

### Bob opens the invitation

Bob opens the link while signed out. As he reads, he thinks of a colleague who recently ran a replication study. He selects **Copy link** to pass along the same proposal.

![Bob’s signed-out view of the published workshop proposal, showing Alice’s handle, the abstract, speaker credits, and the Copy link button.](images/publish_and_share_a_proposal/read_proposal.png)

To try Bob’s part, keep the demo server running and open a fresh private or incognito window on the same computer. Paste Alice’s link into the address bar and stay signed out.

## Steps

| Step | Actor | Action | Use case | Domain |
| --- | --- | --- | --- | --- |
| 1 | Alice | Signs in with her ATproto account. | [Sign in with ATproto](../use_cases/sign_in_with_atproto.md) | [Identity](../domain/identity.md) |
| 2 | Alice | Creates the Forum to Rethink Scientific Incentives. | [Create a forum](../use_cases/create_forum.md) | [Forum](../domain/forum.md), [Identity](../domain/identity.md) |
| 3 | Alice | Publishes **Who gets credit for replication?** as a workshop proposal with an abstract. She can publish as soon as the forum exists. | [Propose a session](../use_cases/propose_session.md) | [Session proposal](../domain/session_proposal.md), [Forum](../domain/forum.md), [Identity](../domain/identity.md) |
| 4 | Alice | Copies the proposal’s public link and sends it to Bob herself. | [Share a proposal](../use_cases/share_proposal.md) | [Session proposal](../domain/session_proposal.md) |
| 5 | Bob | Opens the link and reads the proposal while signed out. | [Read a proposal](../use_cases/read_proposal.md) | [Session proposal](../domain/session_proposal.md), [Forum](../domain/forum.md), [Identity](../domain/identity.md) |
| 6 | Bob | Copies the same proposal’s public link while signed out. | [Share a proposal](../use_cases/share_proposal.md) | [Session proposal](../domain/session_proposal.md) |

## Success

While signed out in a fresh browser, Bob can read **Who gets credit for replication?**, see that it is a workshop proposed by Alice in the Forum to Rethink Scientific Incentives, and read its abstract and any speaker credits. The link he copies opens that same proposal.

## Alternate paths

If Alice cannot sign in, she can try again before creating the forum. If publishing fails, she can correct any reported errors or retry. She can share the proposal once publication succeeds. If Bob’s link is invalid or the proposal is unavailable, the page tells him the requested proposal could not be opened. If the link is invalid, he can ask Alice to send it again.
