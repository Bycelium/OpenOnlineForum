# Specifications

When starting a journey, read the [vision](../vision.md) and [roadmap](../roadmap.md). Keep the roadmap focused on upcoming work and open questions. Remove completed work from it, and link shipped journeys in the [journey index](../journeys/README.md).

Before changing behavior, read the relevant [journeys](../journeys/README.md), [use cases](../use_cases/README.md), and [domain rules](../domain/README.md). Find every affected journey and reuse use cases that describe the same action. Trace shipped behavior through its application entry point, rules, interfaces, implementations, and tests. Search for action and domain terms or use case filenames to find related documents and callers.

Before asking a consequential product question, check existing decisions and pending questions. Present choices as selectable cards and accept answers in cards or free text. A card reply resolves only its own question. Reissue relevant unanswered choices if cards are cleared. Clarify consequential decisions one at a time and work through the relevant invariants and aggregate boundaries one context at a time.

Record agreed behavior in the smallest applicable specification before implementing it. Update the domain when a shared rule or authority changes, the use case when an action or outcome changes, and the journey when a person's goal or sequence changes. Link to the canonical rule when several documents need it.

For new documents, start from the corresponding template and update the relevant index and cross-links. Follow the templates when updating existing documents too.

- The [journey template](../templates/journey.md) describes the person's goal, narrative, linked steps, and observable success.
- The [use case template](../templates/use_case.md) describes one action with Given / When / Then scenarios, including failures and recovery.
- The [domain template](../templates/domain.md) defines the Lifecycle section and the rules for identity or value equality.
