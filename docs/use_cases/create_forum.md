# Create a forum

A signed-in person wants to start a forum for collecting proposals about a shared topic.

## Start a forum while signed out

- **Given** Alice is signed out and viewing the [forum directory](browse_forums.md)
- **When** she selects **Create a forum** at the end of the directory
- **Then** the [combined sign-in page](sign_in_with_atproto.md#sign-in-after-choosing-a-protected-action) opens directly. Signing in continues to the forum creation form.

## Confirm and create a forum

- **Given** Alice is signed in and viewing the [forum directory](browse_forums.md)
- **When** she selects **Create a forum**, enters **Rethink Scientific Incentives** in **Forum name**, and adds the founding description “A place to discuss how incentives shape scientific research.” She selects **Create forum**, reviews the permanent details in **Create this forum?**, and confirms with **Create forum**.
- **Then** the new public forum opens at `/rethink-scientific-incentives` and shows the name and founding description. **Sessions** shows a single **Propose a session** row to [start a proposal](propose_talk.md). The forum appears in the public directory.

## Review details before confirming

- **Given** Alice is on the forum creation form
- **When** she enters **Research Methods** in **Forum name**, leaves **Founding description (optional)** blank, and selects **Create forum**
- **Then** **Create this forum?** shows the permanent name and explains that the founding description will stay blank. Alice can confirm creation or return to her draft.

## Return to the draft

- **Given** Alice is reviewing her forum details in the confirmation dialog
- **When** she selects **Go back** or presses **Escape**
- **Then** the form still shows her name and founding description draft so she can revise it.

## Correct invalid forum details

- **Given** Alice is on the forum creation form
- **When** she leaves **Forum name** blank and selects **Create forum**
- **Then** the form identifies the required name and stays open for corrections. A name can have up to 160 characters and the optional plain-text founding description can have up to 500 characters.

## Find an existing forum with a matching name

- **Given** Alice has created **Rethink Scientific Incentives** and Bob is signed in and viewing the directory
- **When** Bob selects **Create a forum**, enters `rethink   scientific incentives` as its name and a founding description, and selects **Create forum**
- **Then** the form shows the saved name **Rethink Scientific Incentives** and a direct link to open that forum. Bob stays on the form before confirmation with his draft intact and can choose a different name.

## Recover when another person confirms the same name first

- **Given** Alice and Bob are each reviewing a confirmation for **Rethink Scientific Incentives** while the name is still available
- **When** they both select **Create forum** to confirm
- **Then** the first successful confirmation creates one forum. The other person sees its saved name and a direct link to open it, with their own draft intact so they can choose a different name.

## Give distinct forums distinct public addresses

- **Given** Alice is signed in and **Open Science** already opens at `/open-science`
- **When** Alice selects **Create a forum**, enters **Open-Science**, selects **Create forum**, and confirms the details
- **Then** **Open-Science** opens at `/open-science-2`. **Open Science** keeps its existing public address.

## Retry a failed creation

- **Given** Alice is reviewing valid forum details in the confirmation dialog and the service cannot save the new forum
- **When** she confirms by selecting **Create forum**
- **Then** she sees an error and can retry with her draft details.

## Keep a forum draft after an account switch

- **Given** Alice is reviewing her forum draft and the browser has since switched to Bob in another tab
- **When** she selects **Create forum** in the confirmation dialog
- **Then** the page explains that the signed-in account changed. The browser keeps her draft so she can switch back to Alice and try again. The directory still has no forum from this submission.

## Related documents

- [Forum](../domain/forum.md)
- [Forum name](../domain/forum_name.md)
- [Slug](../domain/slug.md)
- [Account](../domain/account.md)
- [Share a talk idea with other researchers](../journeys/share_a_talk_idea_with_other_researchers/README.md)
