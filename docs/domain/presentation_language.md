# Presentation language

A presentation language is an author's description of the language or languages used in a talk.

## Lifecycle

Presentation language is a value object. It is created from the author's text when a talk is published or edited. The `presentationLanguage` field stores the trimmed text. Two values are equal when that text matches. It has no separate identity or lifecycle.

## Rules

- Every published talk has a presentation language.
- The author enters free-form text on one line. After trimming surrounding whitespace, it must contain 1 through 60 characters.
- The text can describe more than one language. The application does not require language codes or use a language picker.
- Only the talk's author can change its presentation language. A change is saved with the talk and keeps its public address.

## Example

Alice enters **English** for her replication talk. If she later enters **English and French**, readers see that text at the same public address.

## Related actions and rules

- [Talk](talk.md)
- [Session](session.md)
- [Publish a talk](../use_cases/publish_talk.md)
- [Edit a talk](../use_cases/edit_talk.md)
- [Read a session](../use_cases/read_session.md)
