# Session

Session groups the kinds of proposals people can publish in a forum. The supported kind is [Talk](talk.md).

## Lifecycle

Session is a grouping type. Each concrete kind defines its lifecycle and identity. See the [Talk lifecycle](talk.md#lifecycle).

Each concrete session is an aggregate root that references a forum by ID. At publication the repository atomically assigns an unused slug scoped to that forum and writes the new session record.

## Rules

- A session belongs to one forum and keeps the same public address within that forum.
- A session has exactly one author, the account that publishes it. A signed-in person can publish a proposal as soon as its forum exists.
- Anyone with a proposal’s public link can read it in its forum and copy the same link while signed out.

## Related actions and rules

- [Forum](forum.md)
- [Identity](identity.md)
- [Talk](talk.md)
- [Propose a talk](../use_cases/propose_talk.md)
- [Browse proposals](../use_cases/browse_proposals.md)
- [Share a proposal](../use_cases/share_proposal.md)
- [Read a proposal](../use_cases/read_proposal.md)
