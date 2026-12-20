# Publish a talk

A researcher wants to publish a talk in an existing forum.

## Publish a talk

- **Given** Alice is signed in and has opened **Rethink Scientific Incentives**, a forum with no editions
- **When** she selects **Add a session**, enters **Who gets credit for replication?** as the title, enters a plain-text abstract describing how she will compare the ways journals and funders recognize replication work, enters **15** in **Estimated duration**, enters **English** in **Presentation language**, and selects **Publish session**
- **Then** the session [opens in the forum’s list](read_session.md) at `/rethink-scientific-incentives/who-gets-credit-for-replication`. Alice sees a **Talk** label, her handle, the abstract, both the 15-minute estimate and **English** presentation language below the abstract, the publication date, and a [public link to share](share_session.md). In the demo, the application [announces the saved session to the newsletter service](notify_forum_subscribers.md). The saved session can appear in [the planned forum digest](notify_forum_subscribers.md#make-a-saved-session-eligible-for-the-forum-digest).

## Start a draft while signed out

- **Given** Charlie is signed out and is viewing **Rethink Scientific Incentives**
- **When** he selects **Add a session**
- **Then** the [combined sign-in page](sign_in_with_atproto.md#sign-in-after-choosing-a-protected-action) opens directly. Signing in continues to that forum’s session form.

## Correct missing session details

- **Given** Alice has opened the session form
- **When** she enters **Who gets credit for replication?** as the title, leaves the abstract blank, enters **15** in **Estimated duration**, enters **English** in **Presentation language**, and selects **Publish session**
- **Then** the form identifies the required abstract and stays open with her draft title. The title can have up to 160 characters and the plain-text abstract can have up to 4,000 characters.

## Require an estimated duration

- **Given** Alice has entered a title and abstract and **English** in **Presentation language** in the session form
- **When** she leaves **Estimated duration** empty and selects **Publish session**
- **Then** the form identifies the estimate as required and keeps her draft.

## Require a presentation language

- **Given** Alice has entered a title, abstract, and **15** in **Estimated duration** in the session form
- **When** she leaves **Presentation language** empty and selects **Publish session**
- **Then** the form identifies the language as required and keeps her draft.

## Publish another talk with the same title

- **Given** Alice has published **Who gets credit for replication?** in **Rethink Scientific Incentives** and Bob is signed in
- **When** Bob selects **Add a session**, enters the same title and his own abstract, enters **5** in **Estimated duration**, enters **French** in **Presentation language**, and selects **Publish session**
- **Then** Bob’s talk opens at `/rethink-scientific-incentives/who-gets-credit-for-replication-2` with its 5-minute estimate and French presentation language. Alice’s original public link still opens her talk.

## Retry a failed publication

- **Given** Alice has opened the session form and the service cannot save the session
- **When** she enters **Who gets credit for replication?**, a valid abstract, **15** in **Estimated duration**, **English** in **Presentation language**, and selects **Publish session**
- **Then** she sees an error and can retry with her draft details.

## Keep a talk draft after an account switch

- **Given** Alice filled out the session form and the browser has since switched to Bob in another tab
- **When** she selects **Publish session**
- **Then** the page explains that the signed-in account changed. Her title, abstract, estimate, and presentation language remain in the form so she can switch back to Alice and try again. The forum still has no talk from this submission.

## Reject an invalid estimated duration

- **Given** Alice has entered a valid title and abstract and **English** in **Presentation language**
- **When** the publication service receives her request with an estimate of **1.5** minutes
- **Then** the service rejects the estimate and saves no session. It does not round the value.

## Reject an estimate outside the allowed range

- **Given** Alice has entered a valid title and abstract and **English** in **Presentation language**
- **When** the publication service receives her request with an estimate of **91** minutes
- **Then** the service rejects the estimate and saves no session.

## Reject an invalid presentation language

- **Given** Alice has entered a valid title and abstract and **15** in **Estimated duration**
- **When** the publication service receives her request with 61 characters in **Presentation language**
- **Then** the service rejects the language and saves no session. The browser input is single-line with a 60-character limit.

## Reject a multiline presentation language

- **Given** Alice has entered a valid title and abstract and **15** in **Estimated duration**
- **When** the publication service receives her request with a line break in **Presentation language**
- **Then** the service rejects the language and saves no session.

## Related documents

- [Forum](../domain/forum.md)
- [Session](../domain/session.md)
- [Talk](../domain/talk.md)
- [Slug](../domain/slug.md)
- [Account](../domain/account.md)
- [Estimated duration](../domain/estimated_duration.md)
- [Presentation language](../domain/presentation_language.md)
- [Share a talk idea with other researchers](../journeys/share_a_talk_idea_with_other_researchers/README.md)
- [Subscribe to forum emails journey](../journeys/subscribe_to_forum_emails/README.md)
