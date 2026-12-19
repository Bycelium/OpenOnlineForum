# Forum digest

A forum digest is a private scheduled email with eligible updates from one subscribed [forum](forum.md). This behavior is proposed.

## Lifecycle

A digest is an entity identified by its normalized recipient email address, forum, and scheduled delivery period. Open Online Forums prepares a digest for each active subscription with eligible updates. Two subscribed forums can each produce their own email on the same day.

The schedule is open. Open Online Forums limits delivery to one provider-accepted digest per normalized address and forum per day, including across retries and new subscriptions to the same forum. Once the provider accepts a digest, omitted updates carry forward to the next scheduled period if they still qualify.

Open Online Forums holds an uncertain handoff for reconciliation and retries only after confirming the provider declined it. A retry keeps the same digest identity. Before each attempt, the application rechecks eligibility and skips the handoff if the address is suppressed or the forum has no eligible updates for that recipient.

## Rules

- The first digest version includes new session proposals from the forum. As categories become available, the forum's digest lists newly announced future event dates first, private scheduling notices for bookmarked sessions second, and new session proposals last. Private scheduling notices require separate explicit opt-in.
- Event date announcements and proposals qualify when the same [forum subscription](forum_subscription.md) is active both at the time of the update and before sending. The application uses delivery history to skip updates already included in an accepted digest for that address and forum.
- The footer link and the email app's one-click action both stop only the original subscription for that digest. Later signups and subscriptions to other forums remain active.
- Open Online Forums owns the update records, eligibility, composition, deduplication, and delivery history. An external email sender delivers the prepared message and reports delivery outcomes, including bounces and complaints, back to the application.
- Open Online Forums keeps recipient addresses, personal scheduling notices, and delivery history in its private application records. How a reader authorizes delivery of private notices from their account to an address remains open.

## Related actions and rules

- [Send a forum digest](../use_cases/send_forum_digest.md)
- [Forum subscription](forum_subscription.md)
- [Subscribe to forum emails](../use_cases/subscribe_to_forum_emails.md)
- [Unsubscribe from proposal emails](../use_cases/unsubscribe_from_proposal_emails.md)
- [Subscribe to forum emails journey](../journeys/subscribe_to_forum_emails/README.md)
