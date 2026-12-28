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

A rule that always holds becomes an automated check that also says how to fix it. Things that need explaining go in AGENTS.md. If a convention lives only in a reviewer's head, the agent can't know it.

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

## 1. Turn the convention into an ArchUnit test

`OrderController` calls `OrderRepository` directly. The reviewer points it out on the first PR and the agent fixes it. The next two PRs do it again, because the agent doesn't remember comments from an old PR. A wiki page has the same problem: the agent doesn't open it while coding. By the third time, write a test:

```java
noClasses().that().resideInAPackage("..controller..")
    .should().dependOnClassesThat().resideInAPackage("..repository..")
    .because("controllers call services; data access lives in the service layer");
```

When it fails, the output includes the `because(...)` text, which tells the agent to move the call into a service.

## 2. Freeze existing violations with FreezingArchRule

If switching the rule on causes many failures at once, wrap it in `FreezingArchRule`. Existing violations are recorded in a list, and from then on only new ones fail the test. Fix an old one and it drops off the list.

## 3. Which rules go in AGENTS.md, hooks or CI

Why the payment module is separate needs explaining, so it goes in AGENTS.md. Things that must never happen, such as pushing straight to main, are blocked with permissions, hooks or CI. Which design fits better is still a reviewer's call.

## 4. Keep the check under 60 seconds

An agent edits and reruns many times within one PR, and a slow check is easily skipped. To see if this is working, track the share of PRs merged without changes and the CI rounds per PR.

## Follow-up questions

- **Is AGENTS.md enough?** No. An agent can read it and still get it wrong, while a check blocks the PR.
- **Who writes the new rule?** The agent can, but see it fail on a real violation before you merge it.
- **Trap:** Answer "reviewers should remind it more carefully" and next week 40% of PRs still come back, on the reviewer's time.
