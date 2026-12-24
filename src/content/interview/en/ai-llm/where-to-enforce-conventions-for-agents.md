---
title: "40% of a coding agent's PRs come back for breaking conventions “everyone on the team knows”. Where do you put those conventions?"
level: senior
access: pro_only
order: 750
subtopic: ai-written-code
tags: [ai-agent, archunit, architecture-test, guardrails]
posts: [codebase-than-thien-voi-ai-agent]
related: [agent-disables-flaky-tests, how-to-test-llm-output, function-calling-who-executes-tools]
quiz:
  question: "For the third time a reviewer tells the agent: controllers must not call repositories directly. Where should this convention live?"
  options:
    - "An automated check (ArchUnit) with `because(...)` explaining the fix"
    - "Repeated in a PR comment each time the agent breaks it"
    - "In the team wiki for newcomers to read during onboarding"
    - "In the reviewer's head, since everyone on the team already knows it"
  answer: 0
  why: "A rule that always holds becomes an automated check; `because(...)` turns a red failure into fix instructions the agent can read. A convention that lives only in a reviewer's head or a wiki does not exist for the agent."
  wrong:
    - "The agent does not remember comments from earlier PRs, so it breaks the rule again and the reviewer repeats the work."
    - "The agent does not read the wiki while coding, and a wiki cannot block a PR that breaks the rule."
    - "An agent cannot ask the reviewer before coding. Unwritten knowledge only surfaces at review, every time."
---

## Short answer

Put each rule at **the cheapest level that is still reliable enough**. A convention that only lives in a reviewer's head **doesn't exist for an agent**; by the third reminder, write a check.

```mermaid
flowchart TD
  A["Review comment<br/>repeated a third time"] --> B["Turn it into a check"]
  B --> C["because: how to fix"]
  C --> D["Agent runs checks<br/>under 60 s"]
  D -->|"red"| E["Agent reads error, fixes"]
```

**3 points to say:**

1. Always-true rules become automated checks.
2. `because(...)` turns an error into a fix instruction.
3. Checks must be fast so agents run them in the loop.

## 1. The four levels for rules?

Like training a newcomer: things to understand go in the handbook; things always true are built into the machine (it flags them itself); things forbidden are locked away; judgement calls go to someone experienced.

| Kind of rule | Lives in |
|---|---|
| Needs context | AGENTS.md |
| Always true | automated checks: ArchUnit, linters |
| Strictly forbidden | hooks, permissions, CI blocks |
| Needs judgement | human review |

## 2. What does ArchUnit with a reason look like?

```java
noClasses().that().resideInAPackage("..controller..")
    .should().dependOnClassesThat().resideInAPackage("..repository..")
    .because("controllers call services; data access lives in the service layer");
```

If old code still violates it, use `FreezingArchRule` to block only new violations.

## 3. Why does check speed matter?

Agents fix and rerun checks many times; slow checks get skipped or waste time. Measure with the share of PRs merged without changes and CI rounds per PR.

## Follow-up questions

- **Is AGENTS.md enough?** It's only a reminder; always-true rules must become checks.
- **What about rules in a wiki?** Agents don't read them, so they don't exist.
- **Trap:** "Reminding the agent in every review works." Endless reminders cost effort; on the third, write a check.
