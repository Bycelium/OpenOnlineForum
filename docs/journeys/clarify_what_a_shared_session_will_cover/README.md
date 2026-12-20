# Clarify what a shared session will cover

Alice has shared **Comparing calibration across field sites** with Charlie. He asks if the talk will cover different kinds of calibration. Alice wants readers of the original link to understand that her talk focuses on sensor calibration.

## Steps

| Step | Actor | Action | Use case | Domain |
| --- | --- | --- | --- | --- |
| [1](#alice-corrects-the-session) | Alice | Opens her English-language talk, estimated at 10 minutes, while signed in. | [Read a session](../../use_cases/read_session.md) | [Talk](../../domain/talk.md), [Session](../../domain/session.md), [Estimated duration](../../domain/estimated_duration.md), [Presentation language](../../domain/presentation_language.md), [Forum](../../domain/forum.md), [Account](../../domain/account.md), [Slug](../../domain/slug.md) |
| [2](#alice-corrects-the-session) | Alice | Edits the title, abstract, estimate, and presentation language and saves the correction. | [Edit a talk](../../use_cases/edit_talk.md) | [Talk](../../domain/talk.md), [Session](../../domain/session.md), [Estimated duration](../../domain/estimated_duration.md), [Presentation language](../../domain/presentation_language.md), [Forum](../../domain/forum.md), [Account](../../domain/account.md), [Slug](../../domain/slug.md) |
| [3](#charlie-opens-the-original-link) | Alice | Signs out so Charlie can use the same browser. | [Sign out](../../use_cases/sign_out.md) | [Authentication](../../domain/authentication.md), [Account](../../domain/account.md) |
| [4](#charlie-opens-the-original-link) | Charlie | Reads the revised talk, now estimated at 12 minutes and presented in English and French, from the original link while signed out. | [Read a session](../../use_cases/read_session.md) | [Talk](../../domain/talk.md), [Session](../../domain/session.md), [Estimated duration](../../domain/estimated_duration.md), [Presentation language](../../domain/presentation_language.md), [Forum](../../domain/forum.md), [Account](../../domain/account.md), [Slug](../../domain/slug.md) |

## Walkthrough

### Alice corrects the session

Alice opens her published talk in **Field Methods Exchange**. It is estimated at **10 minutes** and has **English** as its presentation language. She finds the **Edit session** pencil immediately to the left of **Share** in the right-hand icon group.

![Alice’s published session is expanded with the Edit session pencil immediately left of Share in the right-hand icon group.](images/open_session_to_edit.png)

Alice selects the pencil. The title, abstract, **Estimated duration**, and **Presentation language** become editable in place, and the author and date stay visible. She changes the title to **Comparing sensor calibration across field sites**, explains in the abstract how the team tested every sensor against the same reference instrument, changes the estimate to **12** minutes, and enters **English and French** as the presentation language.

![The title, abstract, estimated duration, and presentation language are editable in place, with Save changes and Cancel below all four fields in that order.](images/edit_session.png)

Alice selects **Save changes**. Her session opens in the forum with the revised title and abstract, a 12-minute estimate, and English and French as its presentation language. The address bar still shows its original link.

### Charlie opens the original link

Alice selects **Sign out** from her account menu. Charlie opens the link Alice already gave him and reads the revised title and abstract, the 12-minute estimate, and the English and French presentation language. He sees the date of the last edit alongside Alice’s credit and the original publication date.

![The original public link opens the updated talk with the revised title and abstract, 12-minute estimate, English and French presentation language, author credit, publication date, and last edit date.](images/read_edited_session.png)

## Success

Charlie can tell from the link he already has that the talk focuses on sensor calibration, see its updated estimate and presentation language, and read how Alice’s team compared the sensors.
