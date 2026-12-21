# Subscribe to forum emails

A reader wants updates from a forum. **Subscribe by email** is available to anyone. The local demo records simulated emails for tooling and does not send real email.

## Review email details before subscribing

- **Given** Charlie is signed out and has opened the empty forum **Rethink Scientific Incentives**
- **When** he selects **Subscribe by email**
- **Then** a compact **Forum updates** popover opens below the button, and **Sessions** stays in place. The popover shows the following message above a field labeled **Email address** and a **Subscribe** button.

  > Get one email for each new session published in Rethink Scientific Incentives.

  The footer explains that he can unsubscribe anytime and links to **Privacy information**, which opens the **Session emails** heading. The local demo also shows **Use an example email address. This demo does not send email.**

## Dismiss the forum updates popover

- **Given** Charlie opened **Forum updates** while reading Alice’s session
- **When** he selects **Close forum updates** (×), presses Escape, or clicks outside the popover
- **Then** the popover closes. His session stays open, **Sessions** stays in place, and he can reopen the popover with **Subscribe by email**.

## Reopen the forum updates popover

- **Given** Charlie has entered an address or completed a signup in **Forum updates**
- **When** he closes the popover and immediately selects **Subscribe by email** again
- **Then** the popover opens with a fresh **Email address** field, empty and focused.

## Subscribe before the first session

- **Given** Charlie is signed out and opens the public forum link to **Rethink Scientific Incentives**, which [has no published sessions yet](browse_sessions.md#find-no-sessions-in-a-forum)
- **When** he selects **Subscribe by email**, enters his email address, and selects **Subscribe**
- **Then** the popover says his address is subscribed to **Rethink Scientific Incentives**. The signup starts immediately without mailbox verification. Charlie can leave the page and [receive an email when the first session is published](notify_forum_subscribers.md). In the local demo, the simulated notification is captured for tooling.

## Subscribe while signed in

- **Given** Alice is signed in and has opened **Rethink Scientific Incentives**
- **When** she selects **Subscribe by email**, enters `reader@example.org` in **Email address**, and selects **Subscribe**
- **Then** the newsletter service activates the subscription for the submitted address independently of Alice’s account. The success message confirms the forum signup without exposing any other subscription or message data.

## Subscribe while reading a talk

- **Given** Charlie is signed out and has no ATproto account. He is reading Alice’s **Who gets credit for replication?** in **Rethink Scientific Incentives**.
- **When** he selects **Subscribe by email** in the forum banner, enters his email address, and selects **Subscribe**
- **Then** the popover says the address is subscribed to **Rethink Scientific Incentives**, and Alice’s session stays open. The subscription immediately qualifies for [emails about new sessions across the forum](notify_forum_subscribers.md).

## Correct an invalid email address

- **Given** Charlie has opened **Forum updates** in **Rethink Scientific Incentives**
- **When** he enters an invalid email address and selects **Subscribe**
- **Then** the form asks him for a valid address and lets him submit it again. The invalid submission sends no email and creates no subscription.

## Request the same subscription again

- **Given** an address already has an active subscription to **Rethink Scientific Incentives**
- **When** a reader selects **Subscribe by email**, enters that address, and selects **Subscribe**
- **Then** the popover gives the same success message as a first subscription and the address still gets only one email per new session. The repeated signup grants no access to other subscriptions or previously prepared messages.

## Retry a failed subscription

- **Given** Charlie has opened **Forum updates** in **Rethink Scientific Incentives** and the service cannot save a subscription
- **When** he enters a valid email address and selects **Subscribe**
- **Then** the form explains that it could not save the subscription and keeps the entered address so Charlie can retry.

## Request a subscription for a missing forum

- **Given** Charlie has a valid email address and the requested forum is unavailable
- **When** his browser submits the address in a subscription request for that forum
- **Then** the service reports that the requested forum could not be opened and creates no subscription.

## Subscribe to a forum for session summaries

Planned for the [forum digest](send_forum_digest.md).

- **Given** Charlie has no ATproto account and has opened **Rethink Scientific Incentives** from its public link
- **When** he selects **Subscribe by email**, enters `charlie@example.org` in **Email address**, and selects **Subscribe**
- **Then** the popover shows “Get occasional summaries of new sessions in Rethink Scientific Incentives. Unsubscribe anytime.” The form immediately confirms updates for the whole forum at the submitted address, with no mailbox verification. The same form works while signed in.

## Subscribe to multiple forums with the same address

- **Given** Charlie is subscribed to **Rethink Scientific Incentives** for the forum digest and has opened **Mapping the Ocean Floor**
- **When** he selects **Subscribe by email**, enters the same address, and selects **Subscribe**
- **Then** the form immediately confirms a separate subscription for **Mapping the Ocean Floor**. Each subscription can receive its own summary of eligible sessions published after that forum’s signup.

## Keep digest signup private when repeated

- **Given** an address already has an active digest subscription to **Rethink Scientific Incentives**
- **When** a reader submits that address again using **Subscribe by email**
- **Then** the form gives the same response as a first signup. The original signup time stays in place, and the reader sees no subscription list or past messages.

## Related documents

- [Forum](../domain/forum.md)
- [Forum subscription](../domain/forum_subscription.md)
- [Read a session](read_session.md)
- [Notify forum subscribers](notify_forum_subscribers.md)
- [Unsubscribe from session emails](unsubscribe_from_session_emails.md)
- [Subscribe to forum emails journey](../journeys/subscribe_to_forum_emails/README.md)
