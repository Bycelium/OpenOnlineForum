# Forum subscription

A forum subscription lets an email address receive updates from one whole [forum](forum.md), independently of [ATproto identity](identity.md).

## Lifecycle

A subscription is an entity identified by its internal subscription ID. It starts when the signup is saved and records the forum, normalized private delivery address, signup time, and signup wording or its version. Unsubscribing records when delivery stopped. A fresh signup after unsubscribing starts a new subscription with a new ID. Older unsubscribe links stay tied to the subscription that received them.

## Rules

- Any reader can subscribe with a valid address, including before the first proposal or while a talk is open. Single opt-in starts delivery without mailbox verification.
- Compare delivery addresses after trimming surrounding whitespace and ignoring case. Each forum and normalized address can have one active subscription. Repeating an active signup gives the same success response and leaves its original signup time in place.
- The address and subscription status are private. Entering an address grants no access to its existing subscriptions or messages.
- A subscription applies to updates from its signup onward. When a subscription stops, any updates that rely on it lose eligibility for future delivery. Signing up again starts eligibility from the new signup time.
- Opening or previewing a forum’s **Unsubscribe** link shows a confirmation page. Submitting the page stops that subscription without requiring sign-in or an email address. Other forum subscriptions remain active.

## Local demo

The demo newsletter service stores subscriptions, inbox messages, and unsubscribe links in memory. The [signup wording](../use_cases/subscribe_to_forum_emails.md#review-email-details-before-subscribing) uses version `forum-proposals-v2`. The service delivers [one email per new proposal](../use_cases/notify_forum_subscribers.md). Its private **Demo inbox** is scoped to the browser profile that started the subscription. Restarting the demo clears the stored state. A POST to the demo newsletter endpoint simulates an email app’s one-click action for that subscription.

## Proposed forum digest

Open Online Forums owns the signup record. An active subscription qualifies the address for a [digest](forum_digest.md) of eligible updates from that forum. Both unsubscribe actions in the digest apply only to its original subscription. A later signup starts a new subscription and shares the same per-address, per-forum daily delivery limit. Signup remains available while signed in or out. Signing in grants no access to private subscription records.

## Related actions and rules

- [Subscribe to forum emails](../use_cases/subscribe_to_forum_emails.md)
- [Notify forum subscribers](../use_cases/notify_forum_subscribers.md)
- [Unsubscribe from proposal emails](../use_cases/unsubscribe_from_proposal_emails.md)
- [Subscribe to forum emails journey](../journeys/subscribe_to_forum_emails/README.md)
- [Forum digest](forum_digest.md)
