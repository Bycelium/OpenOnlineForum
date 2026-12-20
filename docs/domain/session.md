# Session

Session is a public item in a forum. [Talk](talk.md) is its supported concrete kind.

## Lifecycle

Session is a grouping type. Each concrete kind defines its lifecycle and identity. A talk is published as a session in a forum. See the [Talk lifecycle](talk.md#lifecycle).

Each concrete session is an aggregate root that references a forum by ID. At publication the repository atomically assigns an unused slug scoped to that forum and writes the new session record.

## Rules

- A session belongs to one forum and keeps the same public address within that forum.
- A session has exactly one author, the account that publishes it. A signed-in person can publish a session as soon as its forum exists.
- The supported [Talk](talk.md) kind requires author-entered [estimated duration](estimated_duration.md) and [presentation language](presentation_language.md).
- Anyone with a session’s public link can read it in its forum and copy the same link while signed out.

## Related actions and rules

- [Forum](forum.md)
- [Account](account.md)
- [Talk](talk.md)
- [Publish a talk](../use_cases/publish_talk.md)
- [Edit a talk](../use_cases/edit_talk.md)
- [Browse sessions](../use_cases/browse_sessions.md)
- [Share a session](../use_cases/share_session.md)
- [Read a session](../use_cases/read_session.md)
