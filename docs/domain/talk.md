# Talk

A talk is a presentation published as a [session](session.md) in a forum.

## Lifecycle

Talk is an entity. Publishing it creates the talk, assigns its stable internal ID, publication timestamp, and permanent public [slug](slug.md), and makes it public in its forum as a session. Two talks are the same entity when their IDs match. The author can revise the talk’s title, abstract, [estimated duration](estimated_duration.md), and [presentation language](presentation_language.md). An actual change records the time of the last edit and preserves the identity, publication timestamp, slug, and author credit.

## Rules

- A talk has a required title of up to 160 characters, a required plain-text abstract of up to 4,000 characters, a required [estimated duration](estimated_duration.md) from 1 through 90 whole minutes, and a required [presentation language](presentation_language.md).
- The public address uses the forum slug followed by the talk slug.
- Different talks can share a title in a forum. Each gets its own slug and public address.
- Open Online Forums owns the ATproto record for a published talk. The record credits the [author’s account](account.md) with its DID and the handle used at publication.
- A successful publication or edit is immediately visible in hosted public queries. During a PDS interruption, readers can use the last complete saved public-record snapshot.
- Only the account with the author’s DID can edit a published talk. An edit must apply to the version that the author reviewed. Concurrent edits preserve the newer saved version.
- Edits produce no publication announcements.

## Example

Alice publishes **Who gets credit for replication?** in **Rethink Scientific Incentives**. Her abstract describes how she will compare the ways journals and funders recognize replication work.

## Related actions and rules

- [Publish a talk](../use_cases/publish_talk.md)
- [Edit a talk](../use_cases/edit_talk.md)
- [Bookmark](bookmark.md)
- [Read a session](../use_cases/read_session.md)
- [Account](account.md)
- [Session](session.md)
- [Estimated duration](estimated_duration.md)
- [Presentation language](presentation_language.md)
- [Slug](slug.md)
