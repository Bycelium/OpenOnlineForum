# Forum

A forum is a permanent place where people publish sessions about a shared topic.

## Lifecycle

A forum is an entity. Creation assigns its stable internal ID and its permanent public [slug](slug.md). The ID determines identity. Creation fixes the name and founding description. A new forum starts without sessions or editions and can receive sessions as soon as it opens.

## Rules

- A forum has a required, globally unique [forum name](forum_name.md). The plain-text founding description is optional. A blank founding description stays absent.
- Forums and published sessions are public. Visitors can open them while signed out.
- The public forum address uses its saved slug as the first path segment.
- Any signed-in person can create a forum. Creating it grants no organizer authority.
- Open Online Forums owns the ATproto forum record. The record credits the [creator’s account](account.md) with its DID and the handle used at creation. The forum keeps its name, founding description, and address if the creator leaves.
- The hosted public views derive from the application-owned PDS records. A successful creation is visible in the directory immediately. A complete saved snapshot remains readable during PDS interruptions.

## Example

Alice creates **Rethink Scientific Incentives** with a founding description that explains what people might discuss. Charlie sees the name and founding description in the forum banner when he reads Alice’s session.

## Related actions and rules

- [Browse forums](../use_cases/browse_forums.md)
- [Create a forum](../use_cases/create_forum.md)
- [Publish a talk](../use_cases/publish_talk.md)
- [Browse sessions](../use_cases/browse_sessions.md)
- [Forum name](forum_name.md)
- [Account](account.md)
- [Session](session.md)
- [Slug](slug.md)
- [Forum subscription](forum_subscription.md)
