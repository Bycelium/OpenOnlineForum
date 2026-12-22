# Bookmark

A bookmark is a participant's public expression of interest in attending a talk.

## Lifecycle

Bookmark is an aggregate identified by the participant's account DID and the talk's stable AT URI. Marking interest creates the bookmark. Removing interest deletes it. An edit to the talk preserves its AT URI and the bookmark. In hosted operation the record belongs to the participant's ATproto repository.

## Rules

- A participant can create or delete their own bookmark using the active signed-in account. There is at most one bookmark for each participant and talk.
- The public interest count includes the author once and each other participant with a bookmark once. Authorship counts as interest automatically. An author can only create or remove bookmarks for talks by other accounts.
- A participant's interests in a forum include their published talks and the talks they have bookmarked there.
- Saving and removing are idempotent. An unavailable write preserves the last known state and can be retried with the current account.
- Hosted public queries use the indexed records of known participant DIDs. A completed local write updates the index immediately. Startup and periodic synchronization refresh it from the participant repositories, retaining the last successful result when a repository is temporarily unavailable.

## Related actions and rules

- [Mark interest](../use_cases/mark_interest.md)
- [Remove interest](../use_cases/remove_interest.md)
- [Browse sessions](../use_cases/browse_sessions.md)
- [Account](account.md)
- [Talk](talk.md)
