# Subscribe to forum emails

Charlie has no ATproto account. Alice shares the public link to her empty **Rethink Scientific Incentives** forum, and Charlie wants to hear about new proposals.

## Steps

| Step | Actor | Action | Use case | Domain |
| --- | --- | --- | --- | --- |
| [1](#charlie-opens-the-forum) | Charlie | Opens Alice’s public forum link while signed out and sees the empty Sessions list. | [Browse proposals](../../use_cases/browse_proposals.md#find-no-proposals-in-a-forum) | [Forum](../../domain/forum.md), [Session](../../domain/session.md), [Slug](../../domain/slug.md) |
| [2](#charlie-subscribes) | Charlie | Enters his email address and subscribes to **Rethink Scientific Incentives**. | [Subscribe to forum emails](../../use_cases/subscribe_to_forum_emails.md) | [Forum](../../domain/forum.md), [Forum subscription](../../domain/forum_subscription.md) |
| [3](#bob-publishes-a-talk) | Bob | Publishes **Rewarding shared research data** in **Rethink Scientific Incentives**. | [Propose a talk](../../use_cases/propose_talk.md) | [Talk](../../domain/talk.md), [Session](../../domain/session.md), [Forum](../../domain/forum.md), [Identity](../../domain/identity.md), [Slug](../../domain/slug.md) |
| [4](#bob-publishes-a-talk) | Newsletter service | Sends Charlie one email about Bob’s saved proposal. | [Notify forum subscribers](../../use_cases/notify_forum_subscribers.md) | [Forum](../../domain/forum.md), [Forum subscription](../../domain/forum_subscription.md), [Talk](../../domain/talk.md), [Session](../../domain/session.md), [Identity](../../domain/identity.md), [Slug](../../domain/slug.md) |
| [5](#charlie-reads-bobs-proposal) | Charlie | Opens the email link and reads Bob’s proposal while signed out. | [Read a proposal](../../use_cases/read_proposal.md) | [Talk](../../domain/talk.md), [Session](../../domain/session.md), [Forum](../../domain/forum.md), [Identity](../../domain/identity.md), [Slug](../../domain/slug.md) |
| [6](#charlie-unsubscribes) | Charlie | Opens the unsubscribe link and confirms that emails from **Rethink Scientific Incentives** should stop. | [Unsubscribe from proposal emails](../../use_cases/unsubscribe_from_proposal_emails.md) | [Forum](../../domain/forum.md), [Forum subscription](../../domain/forum_subscription.md) |

## Walkthrough

### Charlie opens the forum

Charlie opens Alice’s link while signed out. **Sessions** shows a single **Propose a session** row.

### Charlie subscribes

Charlie selects **Subscribe by email** in the forum banner. He enters `charlie@example.org` in **Email address** and selects **Subscribe**. His subscription starts immediately, and the success message links to **Demo inbox**.

![The Forum updates popover shows the Email address field, Subscribe button, and Privacy information link.](images/subscribe_by_email.png)

![The Forum updates popover confirms the subscription and links to Demo inbox.](images/subscription_saved.png)

### Bob publishes a talk

In another browser profile, Bob signs in and opens **Rethink Scientific Incentives**. He selects **Propose a session**, enters **Rewarding shared research data** in **Session title**, writes his abstract, and selects **Publish proposal**. The newsletter service sends Charlie an email with the forum name, Bob’s handle, and a link to the proposal. The demo sends one email per proposal.

![The Demo inbox shows the first proposal email with Bob’s handle and links to the talk and Unsubscribe.](images/proposal_email.png)

### Charlie reads Bob’s proposal

Charlie opens **Demo inbox** from the subscription confirmation and selects **Rewarding shared research data**. The talk opens in **Rethink Scientific Incentives** while he is signed out.

![Bob’s talk opens at its public address while Charlie is signed out.](images/open_proposal_from_email.png)

### Charlie unsubscribes

Charlie returns to **Demo inbox**, opens **Unsubscribe** in the proposal email, and selects **Unsubscribe** on the page for **Rethink Scientific Incentives**. The page confirms that emails from the forum have stopped.

![The unsubscribe page confirms that emails from Rethink Scientific Incentives have stopped.](images/unsubscribe.png)

## Success

Charlie receives Bob’s proposal email, opens the exact talk without an account, and stops future emails from the forum.
