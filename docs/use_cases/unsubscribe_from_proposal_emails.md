# Unsubscribe from proposal emails

A reader wants to stop updates to one address from one forum. In the local demo, the newsletter service provides a forum unsubscribe page and simulates the email app’s one-click request.

## Preview or open the unsubscribe link

- **Given** Charlie receives a proposal email for **Rethink Scientific Incentives**
- **When** his email app previews the footer’s **Unsubscribe** link or he opens it
- **Then** the page names **Rethink Scientific Incentives** and offers **Unsubscribe**. Delivery continues until he submits the action.

## Unsubscribe through the email footer

- **Given** Charlie has opened the **Unsubscribe** link for **Rethink Scientific Incentives**
- **When** he selects **Unsubscribe** on the newsletter service page
- **Then** the service confirms delivery to his address from that forum has stopped, including pending sends and retries. His subscriptions to other forums continue.

## Use the email app’s one-click unsubscribe

- **Given** Charlie’s email app offers a built-in **Unsubscribe** control for a single-proposal **Rethink Scientific Incentives** message from the local demo
- **When** he selects the app’s control
- **Then** the newsletter service immediately stops delivery for that subscription, including pending sends and retries, without asking Charlie to visit another page.

## Open or submit an unrecognized unsubscribe link

- **Given** an unsubscribe link matches no subscription
- **When** Charlie opens the link or his email app submits an unsubscribe request using it
- **Then** the service reports that the link could not be opened and stops no subscription.

## Keep a later subscription active

- **Given** Charlie unsubscribed and later signed up again with the same address for **Rethink Scientific Incentives**
- **When** he opens or submits **Unsubscribe** from an email sent under his earlier subscription
- **Then** the service reports that delivery under the earlier subscription already stopped. His new subscription remains active.

## Stop updates from a forum digest

Proposed for the [forum digest](send_forum_digest.md).

- **Given** Charlie receives a **Rethink Scientific Incentives** digest and also subscribes to **Mapping the Ocean Floor**
- **When** he opens the footer link and confirms **Unsubscribe** on the page that names **Rethink Scientific Incentives**
- **Then** Open Online Forums confirms that the **Rethink Scientific Incentives** subscription that received the email has stopped. Pending digests and retries for that subscription are skipped, and **Mapping the Ocean Floor** updates continue. Previewing or opening the link alone keeps the subscription active.

## Use one-click unsubscribe from a forum digest

Proposed for the [forum digest](send_forum_digest.md).

- **Given** Charlie receives a **Rethink Scientific Incentives** digest and also subscribes to **Mapping the Ocean Floor**
- **When** he uses the email app’s built-in **Unsubscribe** action on the digest
- **Then** Open Online Forums immediately stops the **Rethink Scientific Incentives** subscription that received the email, including its pending sends and retries. Charlie stays in his email app, and **Mapping the Ocean Floor** updates continue.

## Leave a replacement subscription active

- **Given** Charlie has unsubscribed and later signed up again to the same forum and address
- **When** he uses the footer or email-app unsubscribe from an earlier digest
- **Then** the action applies to the original signup. His new subscription stays active.

## Related documents

- [Forum subscription](../domain/forum_subscription.md)
- [Subscribe to forum emails](subscribe_to_forum_emails.md)
- [Notify forum subscribers](notify_forum_subscribers.md)
- [Subscribe to forum emails journey](../journeys/subscribe_to_forum_emails/README.md)
