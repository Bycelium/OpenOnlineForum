# Authentication

Authentication verifies that a person can act through an ATproto [Account](account.md) and starts a signed-in browser session.

## Lifecycle

An authentication attempt begins when a visitor starts signing in. A successful attempt starts a browser session associated with the authenticated account. A cancelled or failed attempt starts no session. Signing out ends the active session in that browser.

## Rules

- Authentication signs a person in to an existing ATproto account. Open Online Forums does not create ATproto accounts.
- In local development, the predefined Alice and Bob demo accounts can sign in offline and use the same in-memory forums and proposals.
- The active session determines which account can create a forum or publish a proposal. Pages must check that their displayed account still matches the active session before performing those actions.
- Email subscriptions work independently of authentication.

## Related actions and rules

- [Account](account.md)
- [Sign in with ATproto](../use_cases/sign_in_with_atproto.md)
- [Sign out](../use_cases/sign_out.md)
