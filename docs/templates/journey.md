# Journey template

Copy the block to `docs/journeys/verb_object.md` and name the goal in the title. Keep one action per row. Link each row to its canonical use case and every relevant domain document. Reuse those links when an action repeats. Remove optional sections if empty.

See the example journey [Publish and share a proposal](../journeys/publish_and_share_a_proposal.md).

```markdown
# [Goal stated as an action]

[Tell the story of who wants what and why. Include any starting conditions that shape the journey.]

## Steps

| Step | Actor | Action | Use case | Domain |
| --- | --- | --- | --- | --- |
| 1 | [Who acts] | [What they do] | [Use case](../use_cases/action_name.md) | [Domain term](../domain/term_name.md) |
| 2 | [Who acts next] | [What they do] | [Use case](../use_cases/next_action.md) | [Domain term](../domain/other_term.md) |

## Success

[Describe what the people involved can see or do when the goal is met.]

## Alternate paths

[Optional. Describe where the path changes and how the person can proceed.]
```
