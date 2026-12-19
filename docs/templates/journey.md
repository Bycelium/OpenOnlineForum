# Journey template

Copy the block to `docs/journeys/verb_object/README.md` and name the goal in the title. Tell the story in prose and give the steps table one action per row. Link each row to its canonical use case and every relevant domain document. Reuse those links when an action repeats. Remove optional sections if empty.

For an implemented journey, illustrate key moments using screenshots from its tagged Playwright journey. Store them under `docs/journeys/verb_object/images/` with stable filenames and describe what each image shows in its alt text. See the [contributor guide](../agents/README.md#illustrate-implemented-journeys) for how to refresh screenshots and add a README thumbnail.

See the example journey [Share a talk idea with other researchers](../journeys/share_a_talk_idea_with_other_researchers/README.md).

```markdown
# [Goal stated as an action]

[Tell the story of who wants what and why. Include any starting conditions that shape the journey.]

## Walkthrough

### [A meaningful action]

[Describe what the reader does, using the labels they see in the application.]

![Describe the screen and the visible details that matter](images/action_name.png)

## Steps

| Step | Actor | Action | Use case | Domain |
| --- | --- | --- | --- | --- |
| 1 | [Who acts] | [What they do] | [Use case](../../use_cases/action_name.md) | [Domain term](../../domain/term_name.md) |
| 2 | [Who acts next] | [What they do] | [Use case](../../use_cases/next_action.md) | [Domain term](../../domain/other_term.md) |

## Success

[Describe what the people involved can see or do when the goal is met.]

## Alternate paths

[Optional. Describe where the path changes and how the person can proceed.]
```
