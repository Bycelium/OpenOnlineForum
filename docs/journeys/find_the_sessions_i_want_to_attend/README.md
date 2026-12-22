# Find the sessions I want to attend

Bob wants to keep track of talks he hopes to attend in **Mapping the Ocean Floor**. He is signed out when he opens a talk about the gaps between sonar passes.

## Steps

| Step | Actor | Action | Use case | Domain |
| --- | --- | --- | --- | --- |
| [1](#bob-opens-a-session) | Bob | Opens Alice's **What a sonar pass can miss** and reads about the limits of a survey pass. | [Read a session](../../use_cases/read_session.md) | [Forum](../../domain/forum.md), [Talk](../../domain/talk.md) |
| [2](#bob-marks-interest) | Bob | Selects the outlined hand labelled **I'm interested**. | [Mark interest](../../use_cases/mark_interest.md) | [Bookmark](../../domain/bookmark.md), [Talk](../../domain/talk.md) |
| [3](#bob-marks-interest) | Bob | Reads that his interest will be public, signs in, and returns to the same talk with his interest saved. | [Sign in with ATproto](../../use_cases/sign_in_with_atproto.md) | [Account](../../domain/account.md), [Authentication](../../domain/authentication.md), [Bookmark](../../domain/bookmark.md) |
| [4](#bob-finds-his-interests) | Bob | Selects **My interests** in **Sessions**. | [Browse sessions](../../use_cases/browse_sessions.md) | [Forum](../../domain/forum.md), [Bookmark](../../domain/bookmark.md), [Talk](../../domain/talk.md) |
| [5](#bob-removes-an-interest) | Bob | Removes his interest in Alice's talk after his plans change. | [Remove interest](../../use_cases/remove_interest.md) | [Bookmark](../../domain/bookmark.md), [Talk](../../domain/talk.md) |
| [6](#bob-checks-his-own-talk) | Bob | Checks why his own talk stays in **My interests**. | [Remove interest](../../use_cases/remove_interest.md#try-to-remove-interest-in-your-own-talk) | [Bookmark](../../domain/bookmark.md), [Talk](../../domain/talk.md) |

## Walkthrough

To follow along, [start the local demo](../../../CONTRIBUTING.md#run-the-demo) and open it while signed out. The default demo simulates public bookmarks in memory. On the hosted site, sign in with ATproto to write the bookmark to your public repository.

### Bob opens a session

Bob opens **Mapping the Ocean Floor** in the directory and selects **What a sonar pass can miss**. The count beside the outlined raised hand is **1**, which includes Alice as the author.

![Alice's expanded talk shows the outlined hand beside an interest count of 1.](images/open_session.png)

### Bob marks interest

Bob selects the raised hand labelled **I'm interested**. The sign-in page shows **Your interest is public on ATproto**.

![The sign-in page shows the public interest notice above the ATproto sign-in and demo accounts.](images/sign_in_for_interest.png)

Bob chooses **Bob** under **Demo accounts**. He returns to the same talk. The hand is filled and the count is now **2**.

![Bob is signed in and the expanded talk shows a filled raised hand and a count of 2.](images/mark_interest.png)

### Bob finds his interests

Bob selects **My interests** to see the talks he has bookmarked and the ones he published in this forum. His own talk has a filled hand because he counts automatically as its author.

![My interests is active and the forum shows Alice's bookmarked talk with Bob's own talk.](images/my_interests.png)

### Bob removes an interest

When his plans change, Bob selects the filled hand labelled **I'm not interested anymore** on Alice's talk. It leaves **My interests**, where his own talk remains.

![The filtered session list shows Bob's talk after he removes his interest in Alice's talk.](images/remove_interest.png)

### Bob checks his own talk

Bob selects the filled hand on his own talk. The message **You cannot remove your own interest as author of this session** appears in the lower-right corner. His talk remains in **My interests**.

![The filtered list keeps Bob’s talk and an error in the lower-right corner explains why his author interest stays.](images/author_interest_error.png)

## Success

Bob can find the sessions he wants to attend in the forum. Each talk's public count includes its author and the people who have marked interest.
