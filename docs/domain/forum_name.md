# Forum name

A forum name is the permanent public title displayed in the directory and on the forum page.

## Lifecycle

A forum name is a value object. It is formed from the entered text by trimming surrounding whitespace. The stored display value preserves the entered spelling and internal spacing and stays fixed for the life of the forum. For comparison, normalize names to Unicode NFC, trim them, and collapse runs of whitespace. Compare with fixed English collation that ignores case and distinguishes accents and punctuation.

## Rules

- A name is required and can have up to 160 characters.
- Forum names are unique across all accounts.

## Example

**Rethink Scientific Incentives** matches `rethink   scientific incentives`. The directory displays the saved name **Rethink Scientific Incentives**.

## Related actions and rules

- [Forum](forum.md)
- [Browse forums](../use_cases/browse_forums.md)
- [Create a forum](../use_cases/create_forum.md)
