---
title: "40% of a coding agent's PRs come back for breaking conventions “everyone on the team knows”. Where do you put those conventions?"
level: senior
access: pro
order: 740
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
---

## Short answer

Put each rule at **the cheapest level that is still reliable enough**. A convention that lives only in the reviewer's head **doesn't exist for the agent**; when a review comment repeats **a third time**, turn it into a check.

```mermaid
flowchart TD
  A["Review comment<br/>repeated a third time"] --> B["Turn it into a check"]
  B --> C["because: how to fix"]
  C --> D["Agent runs checks<br/>under 60 s"]
  D -->|"red"| E["Agent reads error, fixes"]
```

**3 points to say:**

1. Four levels: needs understanding → **AGENTS.md**; must always hold → **automated checks** (ArchUnit, linters); forbidden → **hooks, permissions, CI blocks**; judgment → **human reviewer**.
2. **`because(...)`** turns a red build into **fix instructions**; for legacy violations use **`FreezingArchRule`**.
3. Checks must be **fast** so the agent runs them in its loop; measure with **the share of PRs merged without fixes** and CI rounds per PR.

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

## Follow-up questions

- **Hard-blocking "never edit a Flyway migration already on `main`"?** A CI step comparing file contents plus a hook blocking edits; an AGENTS.md line is only a reminder.
- **Other languages?** dependency-cruiser or eslint-plugin-boundaries for TypeScript, import-linter for Python.
- **What is AGENTS.md?** An open Markdown format, a README for coding agents (build/test commands, structure, conventions); many tools read it, and the file closest to the edited directory wins.
- **Trap:** "Adding more rules to the context file is enough." The longer the file, the more the agent ignores.

::::deep[FreezingArchRule for legacy codebases]
Adding a new rule to a codebase with 300 existing violations turns the build red at once, and nobody fixes them all in one PR. `FreezingArchRule.freeze(rule)` records current violations in a "violation store" (a file in the repo); later runs fail only on **new violations**, and fixed ones are removed from the store automatically. The violation count can only go down, never up.
::::

::::deep[How to write AGENTS.md / CLAUDE.md]
| Section | Example |
|---|---|
| Commands | `./mvnw -q -pl order test` (about 20 s) |
| Structure | Package by feature, a sample file to imitate |
| Conventions | "controllers call services" (plus: checked by ArchitectureTest) |
| Don't | Don't edit migrations already on `main`, don't add `@Disabled` |

- Short (the Claude Code docs suggest under 200 lines) and specific; no generic lines ("write clean code"), no copied README, no secrets.
- Claude Code reads AGENTS.md when the repo has no CLAUDE.md, or imports it with an `@AGENTS.md` line so every tool shares one source. A context file is not mandatory configuration; to block an action, use a hook.
- Record how long each command takes: agents loop edit → run → read errors many times, and knowing which command takes 20 s and which takes 14 minutes lets them run the fast one inside the loop and the full one at the end.
::::
