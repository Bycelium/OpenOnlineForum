# Slug

A slug is the readable path segment used in the public address of a forum or talk.

## Lifecycle

A slug is a value object. Creating a forum assigns its slug from the forum name. Publishing a talk assigns its slug from the title. The repository reserves and saves the slug in the same operation that creates the forum or talk. The saved slug is permanent and stays the same when the author edits a talk. Slug values compare equal when their stored strings match.

## Rules

- Normalize the source text to Unicode NFC and lowercase it. Replace runs of characters outside Unicode letters, marks, and numbers with a hyphen, then trim leading and trailing hyphens. Preserve letters and accents across scripts.
- Use `forum` or `session` as the base when the source produces no readable segment, such as a name or title made of symbols alone.
- Forum slugs are unique across forums. Reserve site routes and application segments such as `sign-in`, `create-forum`, `api`, `assets`, `demo`, `src`, `node-modules`, and `public`.
- Talk slugs are unique within a forum. Reserve `propose` there for the session form.
- If the base slug is in use or reserved, use the first available suffix starting at `-2`. For example, **Open Science** can receive `open-science` and **Open-Science** can receive `open-science-2` because their [forum names](forum_name.md) are distinct.
- Public links use the saved slug. A forum or talk keeps its own stable internal ID for identity.

## Example

Alice’s forum opens at `/rethink-scientific-incentives`. Her talk opens at `/rethink-scientific-incentives/who-gets-credit-for-replication`.

## Related actions and rules

- [Forum](forum.md)
- [Talk](talk.md)
- [Create a forum](../use_cases/create_forum.md)
- [Publish a talk](../use_cases/publish_talk.md)
- [Edit a talk](../use_cases/edit_talk.md)
- [Read a session](../use_cases/read_session.md)
- [Share a session](../use_cases/share_session.md)
