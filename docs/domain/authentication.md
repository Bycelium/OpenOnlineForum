# Authentication

Authentication verifies that a person can act through an ATproto [Account](account.md) and starts a signed-in browser session.

## Lifecycle

An authentication attempt begins when a visitor starts signing in. It expires after ten minutes. A successful attempt starts a browser session associated with the authenticated account. A cancelled or failed attempt starts no browser session. Signing out ends the active browser session. A hosted pilot browser session expires 12 hours after sign-in.

## Rules

- ATproto sign-in starts a browser session for an existing account. Hosted sign-in requests the bookmark collection’s scoped create and delete permissions. The authorization belongs to the 12-hour browser session.
- The hosted pilot accepts any verified ATproto account for sign-in, forum creation, and session publication. Anyone can read public records without signing in.
- In the default local development and preview modes, the predefined Alice and Bob demo accounts can sign in offline and share in-memory forums, sessions, and bookmarks with people using ATproto sign-in. The optional local PDS demo uses the same sign-in choices and permits bookmark writes from the Alice and Bob test accounts.
- The active browser session determines which account performs a protected action. Pages must check that their displayed account still matches the active browser session before creating a forum, publishing or editing a session, changing a bookmark, or signing out.
- Where available, email subscriptions work independently of authentication.

## Related actions and rules

- [Account](account.md)
- [Bookmark](bookmark.md)
- [Sign in with ATproto](../use_cases/sign_in_with_atproto.md)
- [Sign out](../use_cases/sign_out.md)
