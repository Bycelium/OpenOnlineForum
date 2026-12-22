# Send a forum digest

Charlie wants summaries of new sessions from a forum he subscribes to. Open Online Forums selects the sessions, prepares individual messages, and manages delivery and opt-outs. The daily schedule starts at 16:00 UTC. The local demo runs the same delivery on demand according to its [local delivery rules](../domain/forum_subscription.md#local-demo).

## Read a forum digest

- **Given** Charlie subscribed to **Rethink Scientific Incentives** before Bob published **Rewarding shared research data** and Alice published **Who gets credit for replication?**
- **When** Open Online Forums runs the scheduled delivery at 16:00 UTC
- **Then** the provider receives one message addressed to Charlie from **Open Online Forums**. The subject names the forum. The message lists both sessions at their [exact public addresses](read_session.md), explains why Charlie received it, and includes a reply contact, postal address, and [an unsubscribe link and one-click action](unsubscribe_from_session_emails.md).
- **And** the HTML shows an Open Online Forums masthead, the forum name, **2 new sessions**, linked titles, and **@** author handles. The mobile-friendly layout groups the reason, contact, postal address, and unsubscribe link in the footer.

## Send a single session

- **Given** one session qualifies for Charlie’s digest
- **When** Open Online Forums prepares the message
- **Then** the HTML message says **1 new session**.

## Deliver each forum independently

- **Given** Charlie subscribes to **Rethink Scientific Incentives** and **Mapping the Ocean Floor** using the same address, and both forums have eligible sessions
- **When** both forums have a scheduled delivery on the same day
- **Then** the provider receives two separate messages addressed to Charlie. Each lists the sessions from its own forum.

## Skip sessions outside the active subscription

- **Given** Charlie unsubscribed from a forum and later confirmed a new subscription, and sessions were published before the first signup, during that first subscription, while delivery was stopped, and during the new subscription
- **When** Open Online Forums runs the scheduled delivery
- **Then** the digest includes only sessions published during the new subscription that have yet to appear in an accepted digest. A forum with no eligible sessions sends no message.

## Use the current title and public link

- **Given** Bob published a session during Charlie’s subscription and edited its title before the digest was prepared
- **When** the service prepares the next digest
- **Then** it renders the current title and links to the same public session address. An edit following acceptance creates no entry in a later digest.

## Keep each digest private

- **Given** Charlie and Dana have active subscriptions when a session is published, and Eve has never subscribed
- **When** Open Online Forums runs the scheduled delivery
- **Then** Charlie and Dana get separate messages that reveal no other addresses or subscriptions. Eve receives no digest from that forum. The demo exposes message captures only to the originating browser profile.

## Apply the UTC daily limit across subscription renewals

- **Given** the provider has already accepted a **Rethink Scientific Incentives** digest for Charlie’s normalized address, and another session qualifies later that UTC date
- **When** the service runs again on the same date, including after Charlie stops and confirms another subscription
- **Then** it starts no second digest handoff for that forum and address. An eligible session can carry forward to the next scheduled period.

## Apply unsubscribe or suppression before each handoff

- **Given** the service prepared a digest for Charlie
- **When** Charlie stops the subscription or the service records a verified hard bounce or complaint for the address before the attempt
- **Then** the service skips the handoff, including retries. An unsubscribe leaves Charlie’s other forum subscriptions eligible. Address suppression applies across forums.

## Retry a temporary rejection

- **Given** the provider explicitly rejects Charlie’s digest temporarily
- **When** the retry delay elapses and the service runs again
- **Then** it rechecks the subscription, address suppression, and daily limit before handing off the same prepared message with the same key. A stopped subscription skips the retry.

## Replay a missing response

- **Given** the service received no response to the handoff and the provider might have accepted the message
- **When** the service retries within 24 hours of its first attempt
- **Then** it rechecks send eligibility and sends the frozen message with the original idempotency key, so the provider can return the original acceptance without sending twice.

## Hold an uncertain handoff for reconciliation

- **Given** the provider explicitly reports an unknown outcome, or the application lacks a result at the end of the 24-hour idempotency window
- **When** the service updates delivery state
- **Then** the prepared message stays on hold for reconciliation. Later digests for the same forum and normalized address stay on hold because the date of any acceptance is still unknown. Digests for other forum and address pairs continue.

## Defer a quota rejection

- **Given** the provider explicitly rejects delivery because the quota was reached
- **When** the service processes that response
- **Then** it defers the prepared message for a later attempt. The rejection leaves the retry and daily acceptance counters unchanged.

## Related documents

- [Forum digest](../domain/forum_digest.md)
- [Forum subscription](../domain/forum_subscription.md)
- [Publish a talk](publish_talk.md)
- [Subscribe to forum emails journey](../journeys/subscribe_to_forum_emails/README.md)
