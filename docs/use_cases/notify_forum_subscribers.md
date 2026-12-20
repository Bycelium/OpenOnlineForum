# Notify forum subscribers

In the local demo, the newsletter service records one simulated email for each new talk in a forum a reader subscribes to. It sends no real email and does not retry delivery. Planned retry behavior for forum digests is described in [Retry a temporary rejection](send_forum_digest.md#retry-a-temporary-rejection).

After a session is saved, the application sends one publication to its newsletter service port with the forum and session IDs, forum name, session title, author handle, publication time, and public session link. The demo newsletter service selects eligible subscriptions and records a simulated email with links to the talk and unsubscribe confirmation.

## Email a subscriber about a new talk

- **Given** Charlie subscribed to **Rethink Scientific Incentives** before anyone published a talk there
- **When** Bob publishes the forum’s first talk, **Rewarding shared research data**
- **Then** the local newsletter service stores one simulated email record for Charlie. The message is from **Open Online Forums**, names the forum, Bob’s handle `@bob.example.org`, and the session, and explains why Charlie received it. It includes a reply contact, postal address, an [Unsubscribe link](unsubscribe_from_session_emails.md), and a public link that opens the exact talk while signed out.

## Read a simulated session email in tooling

- **Given** Charlie subscribed from his browser profile and Bob has published the forum’s first talk
- **When** the walkthrough or tooling requests `GET /api/demo/inbox` from Charlie’s browser profile
- **Then** it receives the simulated email records scoped to that profile. Each record includes `sessionPath`, `sessionTitle`, and `unsubscribePath`, which the walkthrough can open directly to read the talk or confirm an unsubscribe. Other browser profiles cannot read Charlie’s simulated messages.

## Deliver only new sessions from the subscribed forum

- **Given** Charlie subscribed to **Rethink Scientific Incentives** after Bob published its first talk, and Dana subscribed only to **Mapping the Ocean Floor**
- **When** Bob publishes another talk in **Rethink Scientific Incentives**
- **Then** Charlie receives one email about the new talk, and Dana receives no email about either talk. Charlie receives no email about the first talk.

## Keep delivery tied to a saved session

- **Given** Bob has opened the session form and saving the talk fails
- **When** he submits the session
- **Then** the application sends no publication to the newsletter service, and subscribers receive no email. Bob can retry publication.

## Keep the published talk available after a handoff failure

- **Given** Bob’s talk has been saved and the newsletter service is unavailable
- **When** the application attempts to hand off the announcement
- **Then** the application records the handoff failure and Bob’s talk stays public at its original address.

## Keep notifications tied to publication

- **Given** Charlie has received a simulated email about Bob’s talk
- **When** Bob [edits](edit_talk.md) the talk
- **Then** the original email stays in Charlie’s inbox and no new announcement appears. The existing email link opens the [revised session](read_session.md#open-an-edited-session).

## Make a saved session eligible for the forum digest

Planned for the [forum digest](send_forum_digest.md).

- **Given** Charlie is subscribed to **Rethink Scientific Incentives** and Bob has opened its session form
- **When** Bob publishes **Rewarding shared research data**
- **Then** the talk opens at its public address and becomes eligible for a scheduled **Rethink Scientific Incentives** digest for Charlie. A session that fails to save produces no digest entry. Pending or failed email delivery leaves the published session available.

## Related documents

- [Publish a talk](publish_talk.md)
- [Read a session](read_session.md)
- [Subscribe to forum emails](subscribe_to_forum_emails.md)
- [Unsubscribe from session emails](unsubscribe_from_session_emails.md)
- [Forum subscription](../domain/forum_subscription.md)
- [Subscribe to forum emails journey](../journeys/subscribe_to_forum_emails/README.md)
