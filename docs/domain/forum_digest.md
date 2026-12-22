# Forum digest

A forum digest is a private scheduled email listing new sessions in one subscribed [forum](forum.md).

## Lifecycle

A digest is an entity identified by an internal ID. The service prepares it for an active subscription and a scheduled delivery period when that forum has eligible sessions. The daily schedule starts at 16:00 UTC. The local demo can run the same delivery logic on demand. Its [delivery behavior](forum_subscription.md#local-demo) depends on the local mail settings and recipient.

The application transactionally stores the prepared message and its delivery state in its private SQLite outbox. Each message freezes the recipient, rendered content, and provider idempotency key at preparation. The service records provider acceptance and the included sessions together. An eligible session can carry forward until included in an accepted digest.

A temporary rejection retries with backoff. An absent response can be retried using the same key and frozen message within 24 hours of the first attempt. An explicitly unknown provider outcome or uncertainty beyond that window is held for reconciliation. A held digest blocks later digests for the same normalized address and forum until the outcome is resolved, because its acceptance date is uncertain. Quota rejections defer delivery without consuming the retry or accepted-digest counters.

## Rules

- Include sessions published while the same [forum subscription](forum_subscription.md) was active. Exclude sessions that already appeared in an accepted digest for that forum and address. Skip delivery periods with no eligible sessions.
- Render the current session title at preparation and link to its permanent public address. Editing a session creates no new digest entry.
- Before every handoff, recheck that the subscription is active, its address is unsuppressed, and the daily limit permits the handoff. The limit is one provider-accepted digest per UTC date for a normalized address and forum, including across subscription renewals. Separate forums have independent limits.
- Send each recipient an individual message. Include why the recipient received the digest, a reply contact, a postal address, and a footer unsubscribe link. The email app’s one-click action uses the RFC 8058 headers. Both unsubscribe actions apply to the original subscription.
- Open Online Forums owns the private subscription, eligibility, suppression, and delivery records. The provider receives a prepared message and opaque correlation ID, and returns delivery events. The service verifies event signatures and processes each event ID once. Hard bounces and complaints suppress the recipient address across forums. Test and sandbox events leave subscription and delivery records unchanged.

## Related actions and rules

- [Send a forum digest](../use_cases/send_forum_digest.md)
- [Forum subscription](forum_subscription.md)
- [Subscribe to forum emails](../use_cases/subscribe_to_forum_emails.md)
- [Unsubscribe from session emails](../use_cases/unsubscribe_from_session_emails.md)
- [Subscribe to forum emails journey](../journeys/subscribe_to_forum_emails/README.md)
