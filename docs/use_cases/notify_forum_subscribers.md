# Notify forum subscribers

In the local demo, the newsletter service records one simulated email for each new talk proposal in a forum a reader subscribes to. It sends no real email and does not retry delivery. Proposed retry behavior for forum digests is described in [Retry a temporary rejection](send_forum_digest.md#retry-a-temporary-rejection).

After a proposal is saved, the application sends one publication to its newsletter service port with the forum and proposal IDs, forum name, proposal title, author handle, publication time, and public proposal link. The demo newsletter service selects eligible subscriptions and records a simulated email with links to the talk and unsubscribe confirmation.

## Email a subscriber about a new talk

- **Given** Charlie subscribed to **Rethink Scientific Incentives** before anyone published a talk there
- **When** Bob publishes the forum’s first talk, **Rewarding shared research data**
- **Then** the local newsletter service stores one simulated email record for Charlie. The message is from **Open Online Forums**, names the forum, Bob’s handle `@bob.example.org`, and the proposal, and explains why Charlie received it. It includes a reply contact, postal address, an [Unsubscribe link](unsubscribe_from_proposal_emails.md), and a public link that opens the exact talk while signed out.

## Read a simulated proposal email in tooling

- **Given** Charlie subscribed from his browser profile and Bob has published the forum’s first talk
- **When** the walkthrough or tooling requests `GET /api/demo/inbox` from Charlie’s browser profile
- **Then** it receives the simulated email records scoped to that profile. Each record includes `proposalPath` and `unsubscribePath`, which the walkthrough can open directly to read the talk or confirm an unsubscribe. Other browser profiles cannot read Charlie’s simulated messages.

## Deliver only new proposals from the subscribed forum

- **Given** Charlie subscribed to **Rethink Scientific Incentives** after Bob published its first talk, and Dana subscribed only to **Mapping the Ocean Floor**
- **When** Bob publishes another talk in **Rethink Scientific Incentives**
- **Then** Charlie receives one email about the new talk, and Dana receives no email about either talk. Charlie receives no email about the first talk.

## Keep delivery tied to a saved proposal

- **Given** Bob has opened the proposal form and saving the talk fails
- **When** he submits the proposal
- **Then** the application sends no publication to the newsletter service, and subscribers receive no email. Bob can retry publication.

## Keep the published talk available after a handoff failure

- **Given** Bob’s talk has been saved and the newsletter service is unavailable
- **When** the application attempts to hand off the announcement
- **Then** the application records the handoff failure and Bob’s talk stays public at its original address.

## Make a saved proposal eligible for the forum digest

Proposed for the [forum digest](send_forum_digest.md).

- **Given** Charlie is subscribed to **Rethink Scientific Incentives** and Bob has opened its proposal form
- **When** Bob publishes **Rewarding shared research data**
- **Then** the talk opens at its public address and becomes eligible for a scheduled **Rethink Scientific Incentives** digest for Charlie. A session proposal that fails to save produces no digest entry. Pending or failed email delivery leaves the published proposal available.

## Related documents

- [Propose a talk](propose_talk.md)
- [Read a proposal](read_proposal.md)
- [Subscribe to forum emails](subscribe_to_forum_emails.md)
- [Unsubscribe from proposal emails](unsubscribe_from_proposal_emails.md)
- [Forum subscription](../domain/forum_subscription.md)
- [Subscribe to forum emails journey](../journeys/subscribe_to_forum_emails/README.md)
