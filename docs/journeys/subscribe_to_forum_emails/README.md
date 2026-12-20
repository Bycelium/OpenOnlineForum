# Subscribe to forum emails

Charlie has no ATproto account. Alice shares the public link to her empty **Rethink Scientific Incentives** forum, and Charlie wants to hear about new sessions.

## Steps

| Step | Actor | Action | Use case | Domain |
| --- | --- | --- | --- | --- |
| [1](#charlie-opens-the-forum) | Charlie | Opens Alice’s public forum link while signed out and sees the empty Sessions list. | [Browse sessions](../../use_cases/browse_sessions.md#find-no-sessions-in-a-forum) | [Forum](../../domain/forum.md), [Session](../../domain/session.md), [Slug](../../domain/slug.md) |
| [2](#charlie-subscribes) | Charlie | Enters his email address and subscribes to **Rethink Scientific Incentives**. | [Subscribe to forum emails](../../use_cases/subscribe_to_forum_emails.md) | [Forum](../../domain/forum.md), [Forum subscription](../../domain/forum_subscription.md) |
| [3](#bob-publishes-a-talk) | Bob | Publishes **Rewarding shared research data**, estimated at 5 minutes and presented in French, in **Rethink Scientific Incentives**. | [Publish a talk](../../use_cases/publish_talk.md) | [Talk](../../domain/talk.md), [Session](../../domain/session.md), [Estimated duration](../../domain/estimated_duration.md), [Presentation language](../../domain/presentation_language.md), [Forum](../../domain/forum.md), [Account](../../domain/account.md), [Slug](../../domain/slug.md) |
| [4](#bob-publishes-a-talk) | Newsletter service | Records a simulated email for Charlie with links to Bob’s saved session and the unsubscribe confirmation. | [Notify forum subscribers](../../use_cases/notify_forum_subscribers.md) | [Forum](../../domain/forum.md), [Forum subscription](../../domain/forum_subscription.md), [Talk](../../domain/talk.md), [Session](../../domain/session.md), [Account](../../domain/account.md), [Slug](../../domain/slug.md) |
| [5](#charlie-reads-bobs-session) | Charlie | Opens the email link and reads Bob’s 5-minute talk in French while signed out. | [Read a session](../../use_cases/read_session.md) | [Talk](../../domain/talk.md), [Session](../../domain/session.md), [Estimated duration](../../domain/estimated_duration.md), [Presentation language](../../domain/presentation_language.md), [Forum](../../domain/forum.md), [Account](../../domain/account.md), [Slug](../../domain/slug.md) |
| [6](#charlie-unsubscribes) | Charlie | Opens the unsubscribe link and confirms that emails from **Rethink Scientific Incentives** should stop. | [Unsubscribe from session emails](../../use_cases/unsubscribe_from_session_emails.md) | [Forum](../../domain/forum.md), [Forum subscription](../../domain/forum_subscription.md) |

## Walkthrough

### Charlie opens the forum

Charlie opens Alice’s link while signed out. **Sessions** shows a single **Add a session** row.

### Charlie subscribes

Charlie selects **Subscribe by email** in the forum banner. He enters `charlie@example.org` in **Email address** and selects **Subscribe**. His subscription starts immediately. The local demo says to use an example email address and that it sends no real email.

![The Forum updates popover shows the Email address field, Subscribe button, and Privacy information link.](images/subscribe_by_email.png)

![The Forum updates popover confirms the address is subscribed to Rethink Scientific Incentives.](images/subscription_saved.png)

### Bob publishes a talk

In another browser profile, Bob signs in and opens **Rethink Scientific Incentives**. He selects **Add a session**, enters **Rewarding shared research data** in **Session title**, writes his abstract, enters **5** in **Estimated duration**, enters **French** in **Presentation language**, and selects **Publish session**. The newsletter service records one simulated email for Charlie with the forum name, Bob’s handle, and links to the session and unsubscribe confirmation.

### Charlie reads Bob’s session

Charlie opens the session link in his notification email and reads **Rewarding shared research data** in **Rethink Scientific Incentives** while signed out. He sees the 5-minute estimate and French presentation language below the abstract. In the local walkthrough, tooling follows the captured message link.

![Bob’s talk opens at its public address with its 5-minute estimate and French presentation language while Charlie is signed out.](images/open_session_from_email.png)

### Charlie unsubscribes

Charlie opens the unsubscribe link in his email and selects **Unsubscribe** on the page for **Rethink Scientific Incentives**. The page confirms that emails from the forum have stopped.

![The unsubscribe page confirms that emails from Rethink Scientific Incentives have stopped.](images/unsubscribe.png)

## Success

Charlie subscribes, opens Bob’s exact talk without an account, sees its estimate and presentation language, and stops future emails from the forum.
