# Subscribe to forum emails

Charlie has no ATproto account. Alice shares the public link to her empty **Rethink Scientific Incentives** forum, and Charlie wants to hear about new sessions. He tries the digest, stops it, and later decides to receive updates again.

## Steps

| Step | Actor | Action | Use case | Domain |
| --- | --- | --- | --- | --- |
| [1](#charlie-opens-the-forum) | Charlie | Opens Alice’s public forum link while signed out and sees the empty Sessions list. | [Browse sessions](../../use_cases/browse_sessions.md#find-no-sessions-in-a-forum) | [Forum](../../domain/forum.md), [Session](../../domain/session.md), [Slug](../../domain/slug.md) |
| [2](#charlie-subscribes) | Charlie | Enters his address and subscribes to **Rethink Scientific Incentives**. | [Subscribe to forum emails](../../use_cases/subscribe_to_forum_emails.md) | [Forum](../../domain/forum.md), [Forum subscription](../../domain/forum_subscription.md) |
| [3](#bob-publishes-a-talk) | Bob | Publishes **Rewarding shared research data**, estimated at 5 minutes and presented in French. | [Publish a talk](../../use_cases/publish_talk.md) | [Talk](../../domain/talk.md), [Session](../../domain/session.md), [Estimated duration](../../domain/estimated_duration.md), [Presentation language](../../domain/presentation_language.md), [Forum](../../domain/forum.md), [Account](../../domain/account.md), [Slug](../../domain/slug.md) |
| [4](#the-forum-sends-a-digest) | Open Online Forums | Prepares Charlie’s scheduled digest, which links to Bob’s session and includes an unsubscribe action. | [Send a forum digest](../../use_cases/send_forum_digest.md) | [Forum digest](../../domain/forum_digest.md), [Forum](../../domain/forum.md), [Forum subscription](../../domain/forum_subscription.md), [Session](../../domain/session.md), [Slug](../../domain/slug.md) |
| [5](#charlie-reads-bobs-session) | Charlie | Opens the digest link and reads Bob’s 5-minute talk in French while signed out. | [Read a session](../../use_cases/read_session.md) | [Talk](../../domain/talk.md), [Session](../../domain/session.md), [Estimated duration](../../domain/estimated_duration.md), [Presentation language](../../domain/presentation_language.md), [Forum](../../domain/forum.md), [Account](../../domain/account.md), [Slug](../../domain/slug.md) |
| [6](#charlie-unsubscribes) | Charlie | Opens the unsubscribe link and confirms that emails from **Rethink Scientific Incentives** should stop. | [Unsubscribe from session emails](../../use_cases/unsubscribe_from_session_emails.md) | [Forum](../../domain/forum.md), [Forum subscription](../../domain/forum_subscription.md) |
| [7](#charlie-rejoins-the-forum-emails) | Charlie | Uses **Notify me by email** again to request a rejoin link. | [Subscribe to forum emails](../../use_cases/subscribe_to_forum_emails.md) | [Forum](../../domain/forum.md), [Forum subscription](../../domain/forum_subscription.md) |
| [8](#charlie-rejoins-the-forum-emails) | Charlie | Opens the link from his mailbox and confirms that he wants to receive digests again. | [Confirm a forum email rejoin](../../use_cases/confirm_forum_email_rejoin.md) | [Forum](../../domain/forum.md), [Forum subscription](../../domain/forum_subscription.md) |

## Walkthrough

### Charlie opens the forum

Charlie opens Alice’s link while signed out. **Sessions** shows a single **Add a session** row.

### Charlie subscribes

Charlie selects **Notify me by email** in the forum banner. He enters `charlie@example.org` in **Email address** and selects **Subscribe**. The form acknowledges his request and his first subscription starts immediately. The local demo uses example addresses and captures messages in place of real delivery.

![The Forum updates popover says new session emails arrive at most once a day and shows Email address, Subscribe, and Privacy information.](images/subscribe_by_email.png)

![The Forum updates popover acknowledges Charlie’s email request for Rethink Scientific Incentives.](images/subscription_saved.png)

### Bob publishes a talk

In another browser profile, Bob signs in and opens **Rethink Scientific Incentives**. He selects **Add a session**, enters **Rewarding shared research data** in **Session title**, writes his abstract, enters **5** in **Estimated duration**, enters **French** in **Presentation language**, and selects **Publish session**.

### The forum sends a digest

The next scheduled delivery includes Bob’s session in a digest for Charlie. The walkthrough advances the demo clock and follows a captured public session link.

![The forum digest names Rethink Scientific Incentives and links to Bob’s new session.](images/forum_digest.png)

### Charlie reads Bob’s session

The digest link opens **Rewarding shared research data** in **Rethink Scientific Incentives** while Charlie is signed out. Charlie sees the 5-minute estimate and French presentation language below the abstract.

![Bob’s talk opens at its public address with its 5-minute estimate and French presentation language while Charlie is signed out.](images/open_session_from_email.png)

### Charlie unsubscribes

Charlie opens the footer’s unsubscribe link and selects **Unsubscribe**. The page confirms that emails from **Rethink Scientific Incentives** have stopped.

![The unsubscribe page confirms that emails from Rethink Scientific Incentives have stopped.](images/unsubscribe.png)

### Charlie rejoins the forum emails

Charlie returns to the forum, opens **Notify me by email**, and submits the same address. The form acknowledges the request. Charlie opens the confirmation from his mailbox and selects **Confirm rejoin**. The page confirms his new subscription, which covers sessions published after confirmation.

![The rejoin email names Rethink Scientific Incentives and offers a confirmation link.](images/rejoin_email.png)

![The rejoin page confirms that Charlie is subscribed to Rethink Scientific Incentives.](images/rejoin.png)

## Success

Charlie subscribes, reads Bob’s exact talk from a digest while signed out, and stops future emails from the forum. When he wants the emails again, he confirms the new subscription from his mailbox.
