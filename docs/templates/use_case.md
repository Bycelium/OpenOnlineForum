# Use case template

Copy the block to `docs/use_cases/verb_object.md` and name one action in the title. Reuse the use case across journeys that call for the same action.

Give each scenario concrete starting conditions, the complete action, and an observable outcome. Put form entry and submission under **When**. Use separate scenarios for relevant failures and recovery paths.

See the example use case [Propose a talk](../use_cases/propose_talk.md).

```markdown
# [Action stated as a verb and object]

[Name who acts and what they want.]

## [Outcome or situation]

- **Given** [the actor and the starting conditions]
- **When** [the actor performs the complete action]
- **Then** [the actor sees or can do something that demonstrates the outcome].

## Related documents

- [Domain term](../domain/term_name.md)
- [Journey](../journeys/journey_name/README.md)
```
