---
title: "40% of a coding agent's PRs come back for breaking conventions “everyone on the team knows”. Where do you put those conventions?"
level: senior
access: pro
order: 360
tags: [ai-agent, archunit, architecture-test, guardrails]
posts: [codebase-than-thien-voi-ai-agent]
related: [what-is-agents-md, agent-disables-flaky-tests, how-to-test-llm-output]
---

## Short answer

Put each rule at the cheapest level that's still reliable: things to understand go in AGENTS.md, things that must always hold go in automated checks such as ArchUnit or linters, things that must never happen are hard-blocked by hooks, permissions or CI, and design judgment stays with human reviewers. A convention that lives only in a reviewer's head doesn't exist for the agent. The third time a review comment repeats, write it as a check.

## Deep dive

### Four levels

| Level | Use for |
| --- | --- |
| AGENTS.md | commands, structure, "to change X look at package Y" |
| Automated checks | architecture invariants, banned APIs, formatting |
| Hooks, permissions, branch protection | don't edit applied migrations, don't read `.env`, don't push to `main` |
| Human review | design, business logic, trade-offs |

### ArchUnit with reasons

```java
@ArchTest
static final ArchRule controllersGoThroughServices =
    noClasses().that().resideInAPackage("..web..")
        .should().dependOnClassesThat().resideInAPackage("..persistence..")
        .because("controllers call services, not repositories");

@ArchTest
static final ArchRule noSystemClock =
    noClasses().should().callMethod(LocalDateTime.class, "now")
        .because("inject java.time.Clock so tests can control time");
```

`because(...)` turns a red failure into fix instructions; the agent reads it and fixes it on the next round. If old code still violates a rule, use `FreezingArchRule` to block only new violations.

### The feedback loop

Checks are useless when slow: no agent runs a 14-minute suite after every edit. Get module tests under 60 seconds and write the command in AGENTS.md. Measure with the share of agent PRs merged without changes and CI rounds per PR.

## Tips & follow-ups

- Hard-block example: "don't edit Flyway migrations already on `main`" needs a CI step comparing file content and a hook blocking edits; an AGENTS.md line is only a reminder.
- Other languages: dependency-cruiser or eslint-plugin-boundaries for TypeScript, import-linter for Python.
- **Common misconception:** adding more rules to the context file is enough. The longer the file, the easier it is for the agent to skip.
