# Browse forums

A visitor wants to find a forum about a topic they care about.

## Compare topics in the public directory

- **Given** Alice is signed out and the directory contains **Urban Bird Ecology** and **Mapping the Ocean Floor**
- **When** she opens the home page
- **Then** **Forums** lists **Mapping the Ocean Floor** above **Urban Bird Ecology**, each with its founding description, and shows **Create a forum** as the final full-width row with a leading plus icon.

## Open a forum from the directory

- **Given** Alice is viewing the public directory while signed out and **Urban Bird Ecology** has no talks
- **When** she selects anywhere in the **Urban Bird Ecology** row
- **Then** the public forum page shows **Urban Bird Ecology** with **Propose a session** as the only row under **Sessions**.

## Find no forums in the directory

- **Given** the directory is empty
- **When** Alice opens the home page
- **Then** **Create a forum** is the only row in the directory.

## Directory unavailable

- **Given** the directory service cannot be reached
- **When** Alice opens the home page
- **Then** the page explains that the directory could not be loaded and offers a retry.

## Related documents

- [Forum](../domain/forum.md)
- [Forum name](../domain/forum_name.md)
- [Identity](../domain/identity.md)
- [Create a forum](create_forum.md)
- [Browse proposals](browse_proposals.md)
- [Share a talk idea with other researchers](../journeys/share_a_talk_idea_with_other_researchers/README.md)
