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

Put each rule at **the cheapest level that's still reliable enough**: what needs understanding goes in **AGENTS.md**, what must always hold goes into **automated checks** (ArchUnit, linters), what must never happen goes into **hooks, permissions or hard CI blocks**, and design judgement stays with **human reviewers**. A convention that lives only in a reviewer's head **doesn't exist for an agent**. A review comment repeated **a third time** becomes a check.

## 1. The four levels?

| Level | Used for |
|---|---|
| AGENTS.md | Commands, structure, "when editing X, look at package Y" |
| Automated checks | Architecture invariants, banned APIs, formatting |
| Hooks, permissions, branch protection | Never edit applied migrations, never read `.env`, never push straight to `main` |
| Human review | Design, business logic, trade-offs |

## 2. What does ArchUnit with reasons look like?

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

- **`because(...)`** turns a red failure into **fix instructions**; the agent reads it and fixes it next round.
- Legacy code with existing violations: **`FreezingArchRule`** blocks only new ones.

## 3. Why does check speed matter?

- A slow check is useless: an agent **won't run a 14-minute suite** after every edit.
- Get module tests **under 60 seconds** and list the command in AGENTS.md.
- Measure effectiveness: **share of agent PRs merged without changes**, **CI rounds per PR**.

## Summary

- Understanding → AGENTS.md; always true → checks; forbidden → hooks/CI; judgement → people.
- A comment repeated a third time becomes a check.
- `because()` makes failures self-explanatory.
- Checks must be fast enough for the agent's loop.

## Follow-up questions

- **Hard-blocking "never edit a Flyway migration already on `main`"?** A CI step comparing file contents plus a hook blocking edits; an AGENTS.md line is only a reminder.
- **Other languages?** dependency-cruiser or eslint-plugin-boundaries for TypeScript, import-linter for Python.
- **Trap:** "Adding more rules to the context file is enough." The longer the file, the more the agent ignores.

::::deep[FreezingArchRule for legacy codebases]
Adding a new rule to a codebase with 300 existing violations turns the build red at once, and nobody fixes them all in one PR. `FreezingArchRule.freeze(rule)` records current violations in a "violation store" (a file in the repo); later runs fail only on **new violations**, and fixed ones are removed from the store automatically. The violation count can only go down, never up.
::::
