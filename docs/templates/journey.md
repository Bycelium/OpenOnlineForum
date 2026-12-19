# Journey template

Copy the block to `docs/journeys/verb_object/README.md` and name one goal in the title. Tell one complete path to that goal with one steps table, one walkthrough, and one success statement. Give each action its own row. Place the steps table before the walkthrough. Link each step number to the heading that describes the action. Headings can be shared when actions belong in the same scene. Link every row to its canonical use case and every relevant domain document. Reuse those links when an action repeats. Put variations, failures, and recovery paths in canonical Given / When / Then use cases. Put future ideas in the roadmap.

For an implemented journey, illustrate key moments using screenshots from its tagged Playwright journey. Store them under `docs/journeys/verb_object/images/` with stable filenames and describe what each image shows in its alt text. See the [contributor guide](../agents/README.md#illustrate-implemented-journeys) for how to refresh screenshots and add a README thumbnail.

See the example journey [Share a talk idea with other researchers](../journeys/share_a_talk_idea_with_other_researchers/README.md).

```markdown
# [Goal stated as an action]

[Tell the story of who wants what and why. Include any starting conditions that shape the journey.]

## Steps

| Step | Actor | Action | Use case | Domain |
| --- | --- | --- | --- | --- |
| [1](#a-meaningful-action) | [Who acts] | [What they do] | [Use case](../../use_cases/action_name.md) | [Domain term](../../domain/term_name.md) |
| [2](#a-meaningful-action) | [Who acts next] | [What they do] | [Use case](../../use_cases/next_action.md) | [Domain term](../../domain/other_term.md) |

## Walkthrough

### [A meaningful action]

[Describe what the reader does, using the labels they see in the application.]

![Describe the screen and the visible details that matter](images/action_name.png)

## Success

[Describe what the people involved can see or do when the goal is met.]
```
