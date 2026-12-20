# Estimated duration

An estimated duration is an author's estimate of how many minutes their talk needs.

## Lifecycle

Estimated duration is a value object. It is created from a whole-minute estimate when an author publishes a talk or saves an edit. Its value is the number of minutes, and two estimates are equal when that number matches. It has no separate identity or lifecycle.

## Rules

- An estimate is a whole number of minutes from 1 through 90.
- Authors enter an estimate directly. The application does not round fractional minutes or infer an estimate from a talk's title or abstract.
- Every published talk has an estimate. Its author must provide a valid estimate when publishing and when saving an edit.
- Only the talk's author can change its estimate. A change is saved with the talk and keeps its public address.

## Example

Alice estimates her replication talk at 15 minutes. If she later changes the estimate to 12 minutes, readers see 12 minutes at the same public address.

## Related actions and rules

- [Talk](talk.md)
- [Session](session.md)
- [Publish a talk](../use_cases/publish_talk.md)
- [Edit a talk](../use_cases/edit_talk.md)
- [Read a session](../use_cases/read_session.md)
