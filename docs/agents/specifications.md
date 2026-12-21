# Specifications

Start from the [product documentation](../README.md). A journey describes why a person acts, what goal they want to reach, and what they can observe when they succeed. Name and tell the journey from that motivation and goal. “Edit a session” names an action, so it belongs as a use case and a journey step. A use case defines one action and its observable outcomes in Given / When / Then scenarios. Put the complete action under When, including any form entry and submission. Give failures and recovery paths their own scenarios. The domain glossary defines terms, business rules, and authority shared by those actions.

Write the journey steps in order in a table with Step, Actor, Action, Use case, and Domain columns. Use one row per action and name who performs it. In each row, link to the canonical use case and each relevant domain document with relative Markdown links. When two actors take the same action or an actor repeats it, use the same links in both rows.

Use `rg` to search for the use case filename, the names of the actions, and relevant domain terms. For example, `rg -l 'publish_talk\.md' docs/journeys` finds the journeys that link to the talk publication use case. Use each journey folder name to find its corresponding test under `tests/journeys/`, then trace the behavior from its application entry point through the rules and service interfaces it uses. Search for interface names to find their implementations and test callers. Check the current tree for dependencies before saving an implementation change or removing code.

Record an agreed change in the smallest applicable specification. Update the domain when a shared rule or authority changes, the use case when an action or outcome changes, and the journey when a person's goal or sequence changes. Reuse the existing use case when another journey needs the same action. Link to the canonical rule when several documents need it.

Give each domain entry a Lifecycle section. Describe when the concept comes into existence and what can change. For an entity or value object, state how identity or value equality works. For a grouping type, link to the concrete kinds that define those rules.

When adding a product document, start from the template linked in its index. Add the document to that index and update cross-links in related specifications.
