# Project vision

Open Online Forums is an experiment in building scientific conferences around permanent, public forums. Researchers can start a forum on a shared topic and publish sessions directly. Readers can discover and share those ideas as soon as they appear. The forum stays open between editions, so new work has a place to go as it emerges.

## From a talk idea to an online edition

A researcher could publish [Who gets credit for replication?](journeys/share_a_talk_idea_with_other_researchers/README.md) in [Rethink scientific incentives](https://openonlineforums.org/rethink-scientific-incentives). Others can read the session, share it with colleagues, and publish related talks in the same forum. At an online edition, the group could draft a standard way to credit replication teams in journal articles.

## Sharing sessions across applications

Our direction is to use ATproto for as much of the public record as possible. A university could build a searchable directory from these public records and link to the same session with author credit, without asking the author to submit it twice. A stable account identifier keeps authorship connected to the same account if the author’s handle or hosting service changes.

Open Online Forums stores the first ATproto forum and talk records in its own repository. Each record credits its creator or author with the account DID and the handle used at publication. Public bookmarks live in participants’ own repositories and refer to the talk’s stable AT URI. Open Online Forums enforces unique forum names and permanent public URLs. If a creator leaves, the forum’s name, founding description, and URL remain intact, and creating a forum grants no organizer privileges.

## Planning future editions

Participants can [mark which talks they want to attend](journeys/find_the_sessions_i_want_to_attend/README.md) and see their interests in each forum today. The priority is to hold the [first edition](roadmap.md#the-first-edition). A volunteer would publish time slots and an external venue link. Authors would choose when to present talks they have published, and participants would use the public programme to join.

For later editions, a [private availability calendar](roadmap.md#share-availability) could help organizers choose which slots to offer. A participant could keep one calendar across forums, with organizers seeing aggregate counts. As sessions and interests change, each edition can build on the last.

## Informal encounters and parallel rooms

Later editions could use venues such as WorkAdventure and Gather to support the informal conversations people have between talks, such as joining a chat after hearing an interesting question. These venues can host parallel sessions and grow as needed, so physical room limits do not require filtering who gets to present.

## Demo and next steps

The local demo covers forum creation, publishing and sharing talks, editing a published talk at the same link, and marking and removing public interest in a session. One sign-in page offers ATproto authentication for existing accounts and the Alice and Bob demo accounts. The default demo keeps forums, talks, and bookmarks in memory. An optional demo saves them to a disposable local ATproto personal data server (PDS) with test accounts for Open Online Forums, Alice, and Bob.

Any reader can [subscribe to forum emails](journeys/subscribe_to_forum_emails/README.md) with an email address. Email subscriptions stay private and work independently of an ATproto account. Daily digests link to the exact sessions published during the subscription. The hosted site sends digests through a mail provider, and the default demo captures messages for the walkthrough. The [roadmap](roadmap.md#forum-emails) proposes a weekly cadence for new-session digests and a dedicated email to announce an edition.
