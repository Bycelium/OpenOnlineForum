# Browse forums

A visitor wants to find a forum about a topic they care about.

## Compare topics in the public directory

- **Given** Alice is signed out and the directory contains **Urban Bird Ecology** and **Mapping the Ocean Floor**
- **When** she opens the home page
- **Then** **Forums** lists **Mapping the Ocean Floor** above **Urban Bird Ecology**, each with its founding description, and shows **Create a forum** as the final full-width row with a leading plus icon.

## Open a forum from the directory

- **Given** Alice is viewing the public directory while signed out and **Urban Bird Ecology** has no talks
- **When** she selects anywhere in the **Urban Bird Ecology** row
- **Then** the public forum page shows **Urban Bird Ecology** with **Add a session** as the only row under **Sessions**.

## Open a forum while its sessions load

- **Given** Alice is viewing the directory and the session list for **Urban Bird Ecology** is slow to arrive
- **When** she selects the forum row
- **Then** its name and description and the **Sessions** heading appear immediately while the site header stays in place. After 200 milliseconds, placeholders matching the session rows appear if the list is still loading. An accessible loading status is available throughout. The list replaces the placeholders when it arrives.

## Return to the directory

- **Given** Alice opened a forum from the directory
- **When** she selects **Open Online Forums** or uses browser Back
- **Then** the directory opens without a document reload. Browser history restores her previous place and focus when she returns to a page.

## Leave before a forum finishes loading

- **Given** Alice opened a forum whose sessions are still loading
- **When** she returns to the directory before the response arrives
- **Then** a late response does not replace the directory or change its address.

## Find no forums in the directory

- **Given** the directory is empty
- **When** Alice opens the home page
- **Then** **Create a forum** is the only row in the directory.

## Wait for the directory

- **Given** Alice opens the home page and the directory request is slow
- **When** the request remains pending for 200 milliseconds
- **Then** the site header and **Forums** heading are visible, an accessible loading status is available, and forum-shaped placeholders appear until the directory arrives.

## Directory unavailable

- **Given** the directory service cannot be reached
- **When** Alice opens the home page
- **Then** the page explains that the directory could not be loaded and offers a retry.

## Browse during a storage interruption

- **Given** the hosted service previously completed a public-record snapshot and the PDS is temporarily unavailable, including after an application restart
- **When** Alice opens the home page
- **Then** the directory shows the forums from the last complete snapshot. The service retries synchronization as the PDS becomes available.

## Open the directory before the first snapshot

- **Given** the hosted service has no complete public-record snapshot and cannot reach the PDS
- **When** Alice opens the home page
- **Then** the directory is unavailable and offers a retry. The service returns HTTP 503 until a complete snapshot is available.

## Related documents

- [Forum](../domain/forum.md)
- [Forum name](../domain/forum_name.md)
- [Account](../domain/account.md)
- [Create a forum](create_forum.md)
- [Browse sessions](browse_sessions.md)
- [Share a talk idea with other researchers](../journeys/share_a_talk_idea_with_other_researchers/README.md)
