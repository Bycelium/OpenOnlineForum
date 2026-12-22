# Share a talk idea with other researchers

Alice wants feedback on a talk about how researchers get credit for replication work. She’s looking for a forum where she can develop the idea and share it with Charlie, who has no account.

## Steps

| Step | Actor | Action | Use case | Domain |
| --- | --- | --- | --- | --- |
| [1](#alice-looks-for-a-forum) | Alice | Looks for a relevant forum in the public directory. | [Browse forums](../../use_cases/browse_forums.md) | [Forum](../../domain/forum.md), [Forum name](../../domain/forum_name.md), [Account](../../domain/account.md) |
| [2](#alice-looks-for-a-forum) | Alice | Opens **Mapping the Ocean Floor** and scans its talks while signed out. | [Browse sessions](../../use_cases/browse_sessions.md) | [Talk](../../domain/talk.md), [Session](../../domain/session.md), [Forum](../../domain/forum.md), [Account](../../domain/account.md) |
| [3](#alice-starts-a-forum) | Alice | Selects **Create a forum**, then signs in to open the form. | [Sign in with ATproto](../../use_cases/sign_in_with_atproto.md) | [Authentication](../../domain/authentication.md), [Account](../../domain/account.md), [Forum](../../domain/forum.md) |
| [4](#alice-starts-a-forum) | Alice | Fills in and confirms the permanent details for **Rethink Scientific Incentives** and opens the new forum. | [Create a forum](../../use_cases/create_forum.md) | [Forum](../../domain/forum.md), [Forum name](../../domain/forum_name.md), [Account](../../domain/account.md), [Slug](../../domain/slug.md) |
| [5](#alice-shares-her-talk-idea) | Alice | Enters the title, abstract, 15-minute estimate, and English presentation language for **Who gets credit for replication?**, then publishes it. | [Publish a talk](../../use_cases/publish_talk.md) | [Talk](../../domain/talk.md), [Session](../../domain/session.md), [Estimated duration](../../domain/estimated_duration.md), [Presentation language](../../domain/presentation_language.md), [Forum](../../domain/forum.md), [Account](../../domain/account.md), [Slug](../../domain/slug.md) |
| [6](#alice-shares-her-talk-idea) | Alice | Copies the public link and sends it to Charlie. | [Share a session](../../use_cases/share_session.md) | [Session](../../domain/session.md), [Forum](../../domain/forum.md), [Account](../../domain/account.md), [Slug](../../domain/slug.md) |
| [7](#alice-signs-out) | Alice | Signs out so Charlie can use the same browser. | [Sign out](../../use_cases/sign_out.md) | [Authentication](../../domain/authentication.md), [Account](../../domain/account.md) |
| [8](#charlie-opens-the-talk) | Charlie | Opens the link and reads Alice’s talk, including its 15-minute estimate and English presentation language, while signed out. | [Read a session](../../use_cases/read_session.md) | [Talk](../../domain/talk.md), [Session](../../domain/session.md), [Estimated duration](../../domain/estimated_duration.md), [Presentation language](../../domain/presentation_language.md), [Forum](../../domain/forum.md), [Account](../../domain/account.md), [Slug](../../domain/slug.md) |
| [9](#charlie-opens-the-talk) | Charlie | Copies the same public link while signed out. | [Share a session](../../use_cases/share_session.md) | [Session](../../domain/session.md), [Forum](../../domain/forum.md), [Account](../../domain/account.md), [Slug](../../domain/slug.md) |

## Walkthrough

To follow along, [start the local demo](../../../CONTRIBUTING.md#run-the-demo) and open it while signed out.

### Alice looks for a forum

On the **Forums** page, Alice finds **Mapping the Ocean Floor**, where researchers discuss charting the seafloor and sharing bathymetric data, and **Urban Bird Ecology**, about how birds adapt to life in cities.

![The signed-out directory shows Create a forum below Mapping the Ocean Floor and Urban Bird Ecology.](images/browse_forums.png)

Alice opens **Mapping the Ocean Floor** and scans the three talks under **Sessions**.

![Mapping the Ocean Floor lists three talks with their authors and publication dates.](images/browse_sessions.png)

She selects **Open Online Forums** to return to the directory and decides to start a forum about how scientific work is recognized.

### Alice starts a forum

Alice selects **Create a forum** below the list. The combined page puts ATproto sign-in before the predefined offline demo accounts. Its handle field starts with the example `yourname.aster.id`. Alice leaves it empty, chooses demo **Alice** (`@alice.example.org`), and opens the forum creation form. Both choices use the same local forums and sessions.

![The sign-in page shows an ATProto handle field and a full-width Sign in with ATProto button above Alice and Bob under Demo accounts.](images/sign_in.png)

In **Forum name**, Alice enters **Rethink Scientific Incentives**. In **Founding description (optional)**, she writes, “A place to discuss how incentives shape scientific research.” Then she selects **Create forum**.

![The forum creation form shows Rethink Scientific Incentives and its founding description.](images/create_forum.png)

In the **Create this forum?** dialog, Alice reviews the permanent name and founding description and selects **Create forum** to confirm.

![The confirmation dialog shows Alice’s forum name and founding description with a warning that both are permanent.](images/confirm_forum.png)

![Rethink Scientific Incentives opens with Add a session as the only row under Sessions.](images/empty_forum.png)

### Alice shares her talk idea

Alice selects **Add a session** and enters **Who gets credit for replication?** in **Session title**. Then she writes her **Abstract**, enters **15** in **Estimated duration**, and enters **English** in **Presentation language**.

> Replication work can take months. Who gets credit when a team checks a published result?
>
> I’ll compare how journals and funders recognize replication work and suggest a way to credit the people who do it.

![The Add a session form shows the talk title, abstract, 15-minute estimate, and English presentation language.](images/publish_talk.png)

Alice selects **Publish session**. When the talk opens in the forum, she opens **Share** below the session row and selects **Copy link**. She sends the link to Charlie and asks for feedback.

### Alice signs out

Alice opens her profile menu in the top-right corner and selects **Sign out** so Charlie can try the link in the same browser.

![Alice’s profile menu is open and shows Signed in as @alice.example.org and Sign out.](images/sign_out.png)

### Charlie opens the talk

Charlie pastes the copied link into the same browser while signed out. He sees Alice’s talk open in **Rethink Scientific Incentives**, with the 15-minute estimate and English presentation language below the abstract. The abstract reminds him of a colleague who recently ran a replication study. He opens **Share** and selects **Copy link** so he can pass the idea along.

![Alice’s talk is expanded in Rethink Scientific Incentives, with Copy link visible in the Share menu.](images/read_session.png)

## Success

Charlie can read Alice’s full talk, including its estimate and presentation language, and copy a link that opens the same session for someone else.
