# Publish and share a proposal

Alice wants to invite people to read her workshop proposal about how researchers get credit for replication. She sends the public link to Bob.

The journey starts with Alice signed out and the forum yet to be created. Bob opens the link in a fresh browser with no saved forum data or sign-in session.

## Steps

| Step | Actor | Action | Use case | Domain |
| --- | --- | --- | --- | --- |
| 1 | Alice | Signs in with her ATproto account. | [Sign in with ATproto](../use_cases/sign_in_with_atproto.md) | [Identity](../domain/identity.md) |
| 2 | Alice | Creates the Forum for Aligned Scientific Incentives. | [Create a forum](../use_cases/create_forum.md) | [Forum](../domain/forum.md), [Identity](../domain/identity.md) |
| 3 | Alice | Publishes **Who gets credit for replication?** as a workshop proposal with an abstract. She can publish as soon as the forum exists. | [Propose a session](../use_cases/propose_session.md) | [Session proposal](../domain/session_proposal.md), [Forum](../domain/forum.md), [Identity](../domain/identity.md) |
| 4 | Alice | Copies the proposal’s public link and sends it to Bob herself. | [Share a proposal](../use_cases/share_proposal.md) | [Session proposal](../domain/session_proposal.md) |
| 5 | Bob | Opens the link and reads the proposal while signed out. | [Read a proposal](../use_cases/read_proposal.md) | [Session proposal](../domain/session_proposal.md), [Forum](../domain/forum.md), [Identity](../domain/identity.md) |
| 6 | Bob | Copies the same proposal’s public link while signed out. | [Share a proposal](../use_cases/share_proposal.md) | [Session proposal](../domain/session_proposal.md) |

## Success

While signed out in a fresh browser, Bob can read **Who gets credit for replication?**, see that it is a workshop proposed by Alice in the Forum for Aligned Scientific Incentives, and read its abstract and any speaker credits. The link he copies opens that same proposal.

## Alternate paths

If Alice cannot sign in, she can try again before creating the forum. If publishing fails, she can correct any reported errors or retry. She can share the proposal once publication succeeds. If Bob’s link is invalid or the proposal is unavailable, the page tells him the requested proposal could not be opened. If the link is invalid, he can ask Alice to send it again.
