# Identity

A person’s identity in the forum is their ATproto account.

## Lifecycle

An ATproto account is an external entity identified by its decentralized identifier (DID). Its public handle can change while the DID and authorship remain stable. On publication or forum creation, the record stores an immutable account reference with the DID and the handle used at that moment. These references are value objects and compare equal when both fields match. The DID identifies the account across references.

## Rules

- Only a signed-in person can create a forum or publish a proposal. Visitors can browse public forums, read proposals, and copy proposal links while signed out.
- When a page shows an account, the active session must match that account before the page can create a forum, publish a proposal, or sign out. The active session determines authorship.
- [Forum subscriptions](forum_subscription.md) use the address entered by the reader and operate independently of account identity.
- Signing out ends the current browser’s session.

## Example

Alice publishes a talk proposal from her account. Charlie sees Alice as the author while reading it signed out.

## Related actions and rules

- [Sign in with ATproto](../use_cases/sign_in_with_atproto.md)
- [Sign out](../use_cases/sign_out.md)
- [Create a forum](../use_cases/create_forum.md)
- [Propose a talk](../use_cases/propose_talk.md)
- [Read a proposal](../use_cases/read_proposal.md)
- [Share a proposal](../use_cases/share_proposal.md)
- [Forum subscription](forum_subscription.md)
