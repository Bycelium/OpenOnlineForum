# Edit a talk

An author wants to revise a published talk's title, abstract, estimated duration, or presentation language while keeping its public link.

## Open the editor in place

- **Given** Alice is signed in and has opened her talk
- **When** she selects the **Edit session** pencil immediately to the left of **Share** in the right-hand icon group
- **Then** the title, abstract, **Estimated duration**, and **Presentation language** become editable in their original positions, and the **Published by** credit stays visible. Focus moves to the title. **Save changes** is left-aligned below all four fields, followed immediately by quiet **Cancel**.

## Save a correction

- **Given** Alice is signed in and has opened her published talk **Comparing calibration across field sites**, estimated at 10 minutes and presented in English, in **Field Methods Exchange**
- **When** she selects **Edit session**, changes **Session title** to **Comparing sensor calibration across field sites**, updates the **Abstract**, changes **Estimated duration** from **10** to **12**, changes **Presentation language** to **English and French**, and selects **Save changes**
- **Then** the expanded session shows the revised title and abstract at its original public address, with the 12-minute estimate and **English and French** presentation language below the abstract. It shows when the last edit was made alongside **Published by**, the original author credit, and publication date. The forum still sorts it by publication date. Readers with the existing link see the revised details. The update produces no new session announcement.

## Save the same details

- **Given** Alice has opened the prefilled edit form for her talk
- **When** she selects **Save changes** with the published title, abstract, 10-minute estimate, and **English** presentation language
- **Then** the same session opens with its existing publication and last-edit information.

## Cancel an edit

- **Given** Alice has opened the edit form and changed any prefilled content field
- **When** she selects **Cancel**
- **Then** the published title, abstract, estimate, and presentation language are visible at the same address, and focus returns to the pencil. Opening the editor again prefills the published details.

## Correct invalid details

- **Given** Alice has opened the edit form for her talk
- **When** she enters a title or abstract that fails the [talk rules](../domain/talk.md#rules) and selects **Save changes**
- **Then** the form identifies the problem and keeps her draft. Readers still see the published details.

## Require an estimated duration when saving

- **Given** Alice has opened the edit form for her talk
- **When** she clears **Estimated duration** and selects **Save changes**
- **Then** the form identifies the estimate as required and keeps her draft. Readers still see the published details.

## Require a presentation language when saving

- **Given** Alice has opened the edit form for her talk
- **When** she clears **Presentation language** and selects **Save changes**
- **Then** the form identifies the language as required and keeps her draft. Readers still see the published details.

## Reject an estimate outside the allowed range

- **Given** Alice has opened the edit form for her talk
- **When** the edit service receives her request with an estimate of **1.5** or **91** minutes
- **Then** the service rejects the estimate. Readers still see the published details.

## Reject an invalid presentation language

- **Given** Alice has opened the edit form for her talk
- **When** the edit service receives her request with 61 characters or a line break in **Presentation language**
- **Then** the service rejects the language. Readers still see the published details. The browser input is single-line with a 60-character limit.

## Read someone else’s talk

- **Given** Bob is signed in, or Charlie is signed out, and has Alice’s talk link
- **When** he opens the link
- **Then** he can read and share the session. Bob and Charlie do not see the **Edit session** pencil. It appears immediately to the left of **Share** in the right-hand icon group for Alice’s account.

## Recover from a failed save

- **Given** Alice opened her edit form and the service cannot save changes, or the browser has switched to Bob in another tab
- **When** she enters valid changes to the title, abstract, **Estimated duration**, and **Presentation language** and selects **Save changes**
- **Then** the form explains the problem and keeps Alice’s draft. She can retry when the service or her account is available again.

## Handle a newer edit

- **Given** Alice opens the edit form and then saves a newer edit to the same talk from another tab
- **When** she submits her draft with **Save changes**, including its title, abstract, estimate, and presentation language
- **Then** the form explains that the session changed and keeps the draft. Readers see the newer published edit.

## Related documents

- [Talk](../domain/talk.md)
- [Session](../domain/session.md)
- [Forum](../domain/forum.md)
- [Account](../domain/account.md)
- [Slug](../domain/slug.md)
- [Estimated duration](../domain/estimated_duration.md)
- [Presentation language](../domain/presentation_language.md)
- [Clarify what a shared session will cover](../journeys/clarify_what_a_shared_session_will_cover/README.md)
