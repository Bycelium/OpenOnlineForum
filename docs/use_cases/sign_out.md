# Sign out

A signed-in person wants to end their session in the current browser.

## Sign out from a public session

- **Given** Alice is signed in and viewing **Who gets credit for replication?** in **Rethink Scientific Incentives**
- **When** she opens the profile menu in the site header, sees **Signed in as @alice.example.org**, and selects **Sign out**
- **Then** her browser session ends and the public session stays open at its address. She can still read the session and copy its link while signed out. **Edit session** is hidden, and any open edit form closes. The public list and count are visible, and **My interests** and the previous account’s selected hand state are cleared.

## Sign out from an author form

- **Given** Alice is signed in and viewing the session form for **Rethink Scientific Incentives**
- **When** she opens the profile menu and selects **Sign out**
- **Then** her browser session ends and the page asks her to [sign in](sign_in_with_atproto.md) before she can use the form.

## Retry a failed sign-out

- **Given** Alice is signed in and the service cannot end her session
- **When** she opens the profile menu and selects **Sign out**
- **Then** she sees an error and can retry while still signed in.

## Sign out from a page showing an earlier account

- **Given** the profile menu still shows Alice after the browser switched to Bob in another tab
- **When** Alice selects **Sign out** from that menu
- **Then** the menu explains that the signed-in account changed. Bob’s session stays active.

## Related documents

- [Authentication](../domain/authentication.md)
- [Account](../domain/account.md)
- [Read a session](read_session.md)
- [Share a talk idea with other researchers](../journeys/share_a_talk_idea_with_other_researchers/README.md)
- [Clarify what a shared session will cover](../journeys/clarify_what_a_shared_session_will_cover/README.md)
