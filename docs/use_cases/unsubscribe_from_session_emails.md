# Unsubscribe from session emails

A reader wants to stop digests to one address from one forum. Each digest carries its own subscription’s footer link and email app one-click action.

## Preview the unsubscribe link

- **Given** Charlie receives a **Rethink Scientific Incentives** digest
- **When** he or his email app opens or previews the footer’s **Unsubscribe** link
- **Then** the link opens a confirmation page naming the forum. The subscription remains active until the page is submitted or the email app performs one-click unsubscribe.

## Unsubscribe through the email footer

- **Given** Charlie has opened the unsubscribe confirmation for **Rethink Scientific Incentives** and also subscribes to **Mapping the Ocean Floor**
- **When** he selects **Unsubscribe** on the page
- **Then** the page confirms that his subscription to **Rethink Scientific Incentives** stopped, including pending sends and retries. **Mapping the Ocean Floor** updates continue.

## Use the email app’s one-click unsubscribe

- **Given** Charlie receives a **Rethink Scientific Incentives** digest with the RFC 8058 unsubscribe headers
- **When** he uses the email app’s built-in **Unsubscribe** action, which submits a one-click POST
- **Then** the service immediately stops that subscription, including pending sends and retries. Charlie stays in his email app and his other subscriptions remain active.

## Open or submit an unavailable unsubscribe link

- **Given** an unsubscribe link matches no subscription
- **When** Charlie opens the link or his email app submits the one-click request
- **Then** the service reports the link is unavailable and stops no subscription.

## Keep a later subscription active

- **Given** Charlie has unsubscribed and then [confirmed a new subscription](confirm_forum_email_rejoin.md) to the same forum
- **When** he opens the earlier digest’s footer link, submits its form, or uses its email app unsubscribe action
- **Then** the service reports that the original subscription has already stopped. The new subscription remains active.

## Related documents

- [Forum subscription](../domain/forum_subscription.md)
- [Subscribe to forum emails](subscribe_to_forum_emails.md)
- [Confirm a forum email rejoin](confirm_forum_email_rejoin.md)
- [Send a forum digest](send_forum_digest.md)
- [Subscribe to forum emails journey](../journeys/subscribe_to_forum_emails/README.md)
