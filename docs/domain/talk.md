# Talk

A talk is a proposed presentation in a forum.

## Lifecycle

Talk is an entity. Publishing its proposal creates the talk, assigns its stable internal ID, publication timestamp, and permanent public [slug](slug.md), and makes it public in its forum. Two talks are the same entity when their IDs match.

## Rules

- A talk has a required title of up to 160 characters and a required plain-text abstract of up to 4,000 characters.
- The public address uses the forum slug followed by the talk slug.
- Different talks can share a title in a forum. Each gets its own slug and public address.
- Open Online Forums owns the ATproto record for a published talk. The record credits the [author’s account](account.md) with its DID and the handle used at publication.

## Example

Alice proposes **Who gets credit for replication?** in **Rethink Scientific Incentives**. Her abstract describes how she will compare the ways journals and funders recognize replication work.

## Related actions and rules

- [Propose a talk](../use_cases/propose_talk.md)
- [Read a proposal](../use_cases/read_proposal.md)
- [Account](account.md)
- [Session](session.md)
- [Slug](slug.md)
