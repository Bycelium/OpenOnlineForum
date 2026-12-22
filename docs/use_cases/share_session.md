# Share a session

A reader wants to give someone the public link to a session.

## Copy and share the public link

- **Given** Charlie is signed out and has **Who gets credit for replication?** open in **Rethink Scientific Incentives**
- **When** he opens **Share** using the solid right-facing arrow with a curved tail below the session row and selects **Copy link**
- **Then** the clipboard contains the session’s public address ending in `/rethink-scientific-incentives/who-gets-credit-for-replication`, and the interface confirms the link was copied. Charlie can send it to someone who can [open the same session](read_session.md).

## Recover when copying fails

- **Given** Charlie has **Who gets credit for replication?** open and his browser blocks clipboard writes
- **When** he opens **Share** and selects **Copy link**
- **Then** he sees a **Public session link** textbox containing the address and can copy it manually.

## Related documents

- [Session](../domain/session.md)
- [Slug](../domain/slug.md)
- [Forum](../domain/forum.md)
- [Account](../domain/account.md)
- [Share a talk idea with other researchers](../journeys/share_a_talk_idea_with_other_researchers/README.md)
