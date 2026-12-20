# Account

An ATproto account identifies the person who creates a forum or publishes a session.

## Lifecycle

An ATproto account is an external entity identified by its decentralized identifier (DID). Its public handle can change while its DID and authorship remain stable. On forum creation or session publication, the public record stores an immutable account reference with the DID and the handle used at that moment. The DID identifies the account across references. Account references are value objects and compare equal when both fields match.

## Rules

- A signed-in person can create a forum or publish a session. Visitors can browse public forums, read sessions, and copy session links while signed out.
- The active authenticated account determines authorship. The author’s DID determines who can edit their session. A page that shows an account must confirm it still matches the active browser session before creating a forum, publishing or editing a session, or signing out.
- [Forum subscriptions](forum_subscription.md) use the address entered by the reader and operate independently of an ATproto account.

## Example

Alice publishes a talk from her account. Charlie sees Alice as its author while reading it signed out.

## Related actions and rules

- [Authentication](authentication.md)
- [Sign in with ATproto](../use_cases/sign_in_with_atproto.md)
- [Sign out](../use_cases/sign_out.md)
- [Create a forum](../use_cases/create_forum.md)
- [Publish a talk](../use_cases/publish_talk.md)
- [Edit a talk](../use_cases/edit_talk.md)
- [Read a session](../use_cases/read_session.md)
- [Share a session](../use_cases/share_session.md)
- [Forum subscription](forum_subscription.md)
