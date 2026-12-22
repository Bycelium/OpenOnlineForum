# Forum subscription

A forum subscription lets an email address receive updates from one whole [forum](forum.md), independently of an [ATproto account](account.md).

## Lifecycle

A subscription is an entity identified by its internal subscription ID. It records the forum, normalized private delivery address, activation time, and signup wording or its version. A first signup activates immediately. Unsubscribing records when delivery stopped. A later signup requires mailbox confirmation and, when confirmed, activates a new subscription with a new ID. Older unsubscribe links stay tied to the original subscription.

A rejoin request has a single-use confirmation link that expires after 24 hours. Opening or previewing the link is read-only. An explicit confirmation activates the replacement subscription, which starts eligibility at confirmation time.

## Rules

- Any reader can use the same signup form, while signed in or out, including before the first session or while a talk is open.
- Compare addresses after trimming surrounding whitespace and ignoring case. Each forum and normalized address can have one active subscription.
- The response to a valid signup request is the same for an address that is new, active, or previously unsubscribed. A repeated active signup keeps the original activation time. Signing in or entering an address grants no access to subscriptions or past messages.
- A session qualifies only if the same subscription was active at publication and is still active when the [forum digest](forum_digest.md) is sent.
- Opening or previewing the digest’s footer **Unsubscribe** link shows a confirmation page. Submitting the page stops the subscription. An email app can also stop it directly using the digest’s one-click unsubscribe action. Both actions work without sign-in and leave other subscriptions in place.
- Include the sender’s postal address in digests and rejoin confirmations.
- A hard bounce or complaint suppresses future mail to that address across forums. Suppression applies to rejoin confirmations and digests.

## Local demo

The demo stores private subscription records in memory and captures messages for each subscribing browser profile. Restarting clears this state. Local development can send messages for `ok@lettermint.dev` to Lettermint preview when its mail settings are complete. Other addresses remain captured. Preview, CI, and the local PDS demo capture all messages.

## Related actions and rules

- [Subscribe to forum emails](../use_cases/subscribe_to_forum_emails.md)
- [Confirm a forum email rejoin](../use_cases/confirm_forum_email_rejoin.md)
- [Unsubscribe from session emails](../use_cases/unsubscribe_from_session_emails.md)
- [Subscribe to forum emails journey](../journeys/subscribe_to_forum_emails/README.md)
- [Forum digest](forum_digest.md)
