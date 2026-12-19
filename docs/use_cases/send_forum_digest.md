# Send a forum digest

Proposed. Charlie wants occasional summaries of new session proposals from a forum he subscribes to. Open Online Forums selects eligible proposals, assembles each private email, manages subscriptions and unsubscribe actions, and records delivery attempts. The email provider receives individual messages and reports delivery outcomes.

## Send one summary for a forum

- **Given** Charlie [subscribed](subscribe_to_forum_emails.md#subscribe-to-a-forum-for-proposal-summaries) with `charlie@example.org` to **Rethink Scientific Incentives** before Bob published **Rewarding shared research data** and Alice published **Who gets credit for replication?**
- **When** Open Online Forums runs a scheduled delivery for that forum
- **Then** it hands off one email from **Open Online Forums** addressed to Charlie. The subject names the forum. The message lists both proposals with their authors and [exact public links](read_proposal.md), explains that Charlie subscribed to the forum’s updates, and includes a reply contact, postal address, and [an unsubscribe link](unsubscribe_from_proposal_emails.md#stop-updates-from-a-forum-digest).

## Deliver each forum independently

- **Given** Charlie has [subscribed to both forums](subscribe_to_forum_emails.md#subscribe-to-multiple-forums-with-the-same-address) with the same address. Both forums have eligible proposals, including Dana’s **Sharing sonar data from small research vessels** in **Mapping the Ocean Floor**.
- **When** both forums have a scheduled delivery on the same day
- **Then** the application hands off two separate emails to Charlie, each containing only the proposals from its own forum. If only one forum has eligible proposals at delivery time, that forum can send a digest on its own.

## Skip scheduled periods without eligible updates

- **Given** the only proposals in a forum were published before Charlie subscribed or were included in a digest the provider already accepted
- **When** Open Online Forums runs a scheduled delivery for that forum
- **Then** it sends no email to Charlie. A later digest with new proposals still excludes those earlier items.

## Keep each address's digest private

- **Given** Charlie and Dana have active subscriptions to **Mapping the Ocean Floor** before an eligible proposal is published, and Eve has never subscribed to the forum
- **When** Open Online Forums runs a scheduled delivery for that forum
- **Then** it hands off separate messages for Charlie and Dana without revealing each other’s addresses or subscriptions. Eve receives no message from that forum.

## Allow at most one accepted digest per forum and address per day

- **Given** the provider has already accepted a **Rethink Scientific Incentives** digest for Charlie’s normalized email address and a new proposal arrives later that day
- **When** the application reruns that delivery period or processes a different delivery period for the same forum on that day
- **Then** it keeps the recorded acceptance and starts no second handoff for that forum and address. This limit also applies if Charlie has stopped and renewed the subscription that day. The new proposal can appear in the next scheduled period for which it still qualifies.

## Skip a suppressed address

- **Given** Charlie has an active forum subscription with an eligible update, and Open Online Forums has recorded a delivery suppression for his address
- **When** Open Online Forums runs a scheduled delivery for that forum
- **Then** the application skips his address and hands off digests for other eligible recipients.

## Apply an unsubscribe before the first handoff

- **Given** a digest for **Rethink Scientific Incentives** has been prepared for Charlie
- **When** he unsubscribes from the forum before the application hands off the email
- **Then** the application skips that digest. It can still send an eligible **Mapping the Ocean Floor** digest under Charlie’s separate subscription.

## Retry a temporary rejection

- **Given** the provider explicitly reports a temporary rejection before accepting Charlie’s **Rethink Scientific Incentives** digest
- **When** the application retries the digest
- **Then** it keeps the attempt history for the same forum, address, and delivery period. It rechecks suppression and eligibility and retries only when there are still eligible proposals and the provider has accepted no digest for that forum and address that day. If the original subscription has stopped, it skips the retry.

## Record an uncertain handoff

- **Given** the provider’s response times out and the application cannot determine whether it accepted Charlie’s digest for the forum
- **When** the application processes the missing response
- **Then** its delivery history shows an uncertain handoff. The application waits for confirmation of the outcome before deciding whether it can retry, since a timeout can follow acceptance.

## Order updates by category when more categories exist

The first version includes new session proposals. Event date announcements and personal scheduling notices can be added later.

- **Given** a subscribed forum has eligible event date announcements, private scheduling notices for its bookmarked sessions that Charlie opted to hear about, and new session proposals
- **When** the application assembles his forum digest
- **Then** the email lists event date announcements first, personal scheduling notices second, and new session proposals third. It omits empty categories.

## Related documents

- [Forum digest](../domain/forum_digest.md)
- [Forum subscription](../domain/forum_subscription.md)
- [Notify forum subscribers](notify_forum_subscribers.md)
- [Subscribe to forum emails journey](../journeys/subscribe_to_forum_emails/README.md)
