# Confirm a forum email rejoin

A reader who previously unsubscribed wants to receive new digests from the same forum again. A confirmation message lets the mailbox owner approve the request.

## Preview a rejoin confirmation

- **Given** Charlie previously unsubscribed from **Rethink Scientific Incentives** and has requested another subscription for the same address
- **When** Charlie or his email app opens or previews the link in the confirmation message
- **Then** the **Rejoin Rethink Scientific Incentives** page offers **Confirm rejoin**. Opening or previewing the page leaves the subscription inactive.

## Confirm a rejoin

- **Given** Charlie has a rejoin confirmation link issued in the past 24 hours and has opened the confirmation page
- **When** he selects **Confirm rejoin**
- **Then** the service activates a new subscription and confirms it on the page. The link can be used once. The new subscription qualifies for sessions published after its own activation and keeps the same forum and address daily digest limit.

## Open or submit an expired or used link

- **Given** Charlie has a rejoin confirmation link that expired or was already used
- **When** he opens the link or submits its confirmation
- **Then** the service reports that the link is unavailable and creates no new subscription. Charlie can use **Subscribe by email** to request a new link if delivery is still stopped.

## Related documents

- [Forum subscription](../domain/forum_subscription.md)
- [Subscribe to forum emails](subscribe_to_forum_emails.md)
- [Unsubscribe from session emails](unsubscribe_from_session_emails.md)
- [Subscribe to forum emails journey](../journeys/subscribe_to_forum_emails/README.md)
