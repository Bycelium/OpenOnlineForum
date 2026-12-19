# Sign in with ATproto

A visitor wants to take an action that requires an ATproto account. In the local demo, the sign-in page lists **Alice** (`@alice.example.org`) and **Bob** (`@bob.example.org`) under **Demo accounts**.

## Sign in from the forum directory

- **Given** Alice is signed out and viewing the public [forum directory](browse_forums.md)
- **When** she selects **Sign in** in the site header and chooses **Alice** (`@alice.example.org`) under **Demo accounts** on the sign-in page
- **Then** she returns to the directory and sees her handle.

## Sign in to create a forum

- **Given** Alice is signed out and has selected **Create a forum** in the directory
- **When** she chooses **Alice** (`@alice.example.org`) under **Demo accounts** on the sign-in page
- **Then** the [forum creation form](create_forum.md) opens with **Forum name** and **Founding description (optional)**.

## Sign in to propose a session

- **Given** Alice is signed out and has selected **Propose a session** in **Rethink Scientific Incentives**
- **When** she chooses **Alice** (`@alice.example.org`) under **Demo accounts** on the sign-in page
- **Then** she can enter a title and an abstract in that forum’s proposal form.

## Switch demo accounts

- **Given** Alice is signed in on a shared browser and Bob wants to use his account
- **When** Alice [signs out](sign_out.md), then Bob opens **Sign in** from the forum directory and chooses **Bob** under **Demo accounts**
- **Then** Bob returns to the directory with `@bob.example.org` as the active account.

## Cancel or retry sign-in

- **Given** Alice is on the sign-in page after selecting **Sign in** from the forum directory
- **When** she leaves the page or the account service fails to sign her in
- **Then** she remains signed out and can try again. She can still explore public forums and [open public proposals](read_proposal.md).

## Related documents

- [Identity](../domain/identity.md)
- [Forum](../domain/forum.md)
- [Share a talk idea with other researchers](../journeys/share_a_talk_idea_with_other_researchers/README.md)
