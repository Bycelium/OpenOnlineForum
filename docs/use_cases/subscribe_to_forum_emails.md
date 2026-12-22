# Subscribe to forum emails

A reader wants updates from a forum. **Notify me by email** is available to anyone. The local demo captures messages for tooling.

## Review email details before subscribing

- **Given** Charlie is signed out and has opened the empty forum **Rethink Scientific Incentives**
- **When** he selects **Notify me by email**
- **Then** a compact **Forum updates** popover opens below the button, and **Sessions** stays in place. The popover says “We’ll email you when **Rethink Scientific Incentives** has new sessions, at most once a day.” It includes an empty **Email address** field, **Subscribe**, **Unsubscribe anytime.**, and **Privacy information**.

## Read the email privacy notice

- **Given** Charlie has opened **Forum updates**
- **When** he selects **Privacy information**
- **Then** a new tab opens the same privacy notice as the direct privacy page address. The hosted site and local demo show one notice about email handling on openonlineforums.org. It explains the update frequency, Lettermint’s delivery role, address privacy, unsubscribing and rejoining, retained history, and suppression after hard bounces or spam complaints.

## Dismiss the forum updates popover

- **Given** Charlie opened **Forum updates** while reading Alice’s session
- **When** he selects **Close forum updates** (×), presses Escape, or clicks outside the popover
- **Then** the popover closes. His session stays open, **Sessions** stays in place, and he can reopen the popover with **Notify me by email**.

## Reopen the forum updates popover

- **Given** Charlie has entered an address or completed a signup in **Forum updates**
- **When** he closes the popover and immediately selects **Notify me by email** again
- **Then** the popover opens with a fresh **Email address** field, empty and focused.

## Subscribe before the first session

- **Given** Charlie is signed out and opens the public link to **Rethink Scientific Incentives**, which [has no published sessions yet](browse_sessions.md#find-no-sessions-in-a-forum)
- **When** he selects **Notify me by email**, enters his address, and selects **Subscribe**
- **Then** the form says **Email request received for Rethink Scientific Incentives. If you need to confirm, check your email.** A first subscription activates immediately and qualifies for [digests](send_forum_digest.md) about sessions published after activation.

## Subscribe while signed in

- **Given** Alice is signed in and has opened **Rethink Scientific Incentives**
- **When** she selects **Notify me by email**, enters `reader@example.org` in **Email address**, and selects **Subscribe**
- **Then** the service activates a first subscription for the submitted address independently of Alice’s account. The form acknowledges the request and reveals no subscription or message history.

## Subscribe while reading a talk

- **Given** Charlie is signed out and is reading Alice’s **Who gets credit for replication?** in **Rethink Scientific Incentives**
- **When** he selects **Notify me by email** in the forum banner, enters his address, and selects **Subscribe**
- **Then** the form acknowledges the request and Alice’s session stays open. A first subscription immediately qualifies for future digests from the whole forum.

## Subscribe to multiple forums with the same address

- **Given** Charlie subscribes to **Rethink Scientific Incentives** and opens **Mapping the Ocean Floor**
- **When** he selects **Notify me by email**, enters the same address, and selects **Subscribe**
- **Then** the form acknowledges the request and a separate subscription activates. Each forum can send its own digest of eligible sessions published during its subscription.

## Request the same subscription again

- **Given** an address already has an active subscription to **Rethink Scientific Incentives**
- **When** a reader selects **Notify me by email**, enters that address with different capitalization or surrounding whitespace, and selects **Subscribe**
- **Then** the form gives the same acknowledgment as a first signup. The original activation time stays in place, and the response exposes no status or message history.

## Request to rejoin after unsubscribing

- **Given** Charlie stopped **Rethink Scientific Incentives** emails
- **When** a reader selects **Notify me by email**, enters Charlie’s address, and selects **Subscribe**
- **Then** the form gives the same acknowledgment as a first signup. Charlie receives a [rejoin confirmation](confirm_forum_email_rejoin.md) with the sender’s postal address. Delivery stays stopped until he confirms.

## Correct an invalid email address

- **Given** Charlie has opened **Forum updates** in **Rethink Scientific Incentives**
- **When** he enters an invalid address and selects **Subscribe**
- **Then** the form asks him for a valid address and lets him submit again. The invalid submission sends no email and creates no subscription.

## Retry a failed subscription request

- **Given** Charlie has opened **Forum updates** and the service cannot save a subscription request
- **When** he enters a valid address and selects **Subscribe**
- **Then** the form explains that it could not save the request and keeps the entered address so Charlie can retry.

## Request a subscription for a missing forum

- **Given** Charlie has a valid address and the requested forum is unavailable
- **When** his browser submits the address in a signup request for that forum
- **Then** the service reports that the requested forum could not be opened and creates no subscription.

## Try delivery in local development

- **Given** the local mail token and required sender and route settings are complete
- **When** a reader subscribes `ok@lettermint.dev`, a session is published, and the developer advances to the next delivery day
- **Then** the digest is sent to Lettermint preview. After unsubscribe and resubscription, the rejoin message is sent immediately. Other addresses remain in their subscribing browser profile’s captured inbox.

- **Given** the local token is absent or blank
- **When** the developer starts the demo
- **Then** mail remains captured offline. Preview, CI, and the local PDS demo remain offline.

- **Given** a nonblank local token and incomplete or invalid mail settings
- **When** the developer starts the demo
- **Then** the demo explains how to run `pnpm run setup` and continues offline. Provider failures are reported when delivery is enabled.

## Related documents

- [Forum](../domain/forum.md)
- [Forum subscription](../domain/forum_subscription.md)
- [Confirm a forum email rejoin](confirm_forum_email_rejoin.md)
- [Send a forum digest](send_forum_digest.md)
- [Unsubscribe from session emails](unsubscribe_from_session_emails.md)
- [Subscribe to forum emails journey](../journeys/subscribe_to_forum_emails/README.md)
