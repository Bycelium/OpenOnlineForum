# Account

An ATproto account identifies the person who creates a forum or publishes a proposal.

## Lifecycle

An ATproto account is an external entity identified by its decentralized identifier (DID). Its public handle can change while its DID and authorship remain stable. On forum creation or proposal publication, the public record stores an immutable account reference with the DID and the handle used at that moment. The DID identifies the account across references. Account references are value objects and compare equal when both fields match.

## Rules

- A signed-in person can create a forum or publish a proposal. Visitors can browse public forums, read proposals, and copy proposal links while signed out.
- The active authenticated account determines authorship. A page that shows an account must confirm it still matches the active browser session before creating a forum, publishing a proposal, or signing out.
- [Forum subscriptions](forum_subscription.md) use the address entered by the reader and operate independently of an ATproto account.

## Example

Alice publishes a talk proposal from her account. Charlie sees Alice as its author while reading it signed out.

## Related actions and rules

- [Authentication](authentication.md)
- [Sign in with ATproto](../use_cases/sign_in_with_atproto.md)
- [Sign out](../use_cases/sign_out.md)
- [Create a forum](../use_cases/create_forum.md)
- [Propose a talk](../use_cases/propose_talk.md)
- [Read a proposal](../use_cases/read_proposal.md)
- [Share a proposal](../use_cases/share_proposal.md)
- [Forum subscription](forum_subscription.md)
