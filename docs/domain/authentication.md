# Authentication

Authentication verifies that a person can act through an ATproto [Account](account.md) and starts a signed-in browser session.

## Lifecycle

An authentication attempt begins when a visitor starts signing in. It expires after ten minutes. A successful attempt starts a browser session associated with the authenticated account. A cancelled or failed attempt starts no session. Signing out ends the active session in that browser. A hosted pilot session expires 12 hours after sign-in.

## Rules

- ATproto sign-in starts a browser session for an existing account.
- The hosted pilot accepts any verified ATproto account for sign-in, forum creation, and proposal publication. Anyone can read public records without signing in.
- In the default local development and preview modes, the predefined Alice and Bob demo accounts can sign in offline and share in-memory forums and proposals with people using ATproto sign-in. The optional local PDS demo uses the same sign-in choices and test accounts for Alice and Bob.
- The active session determines which account can create a forum or publish a proposal. Pages must check that their displayed account still matches the active session before performing those actions.
- Where available, email subscriptions work independently of authentication.

## Related actions and rules

- [Account](account.md)
- [Sign in with ATproto](../use_cases/sign_in_with_atproto.md)
- [Sign out](../use_cases/sign_out.md)
