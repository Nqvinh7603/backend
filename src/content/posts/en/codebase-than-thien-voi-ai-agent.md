---
title: "An AI-agent-friendly codebase: AGENTS.md, fast tests, machine-checked conventions"
description: "Coding agents break your conventions because nothing told them the conventions exist. This post goes from a first AGENTS.md, to ArchUnit tests that replace review comments, to a test suite fast enough for the agent to run."
date: 2026-11-27
area: oop-design
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [ai-agent, agents-md, archunit, fast-feedback, developer-experience, clean-code]
coverIcon: "lucide:bot"
---

> **Backend in the AI era** series: [1. Calling an LLM from the backend](/en/posts/goi-llm-tu-backend) · [2. LLM API cost and latency](/en/posts/chi-phi-va-do-tre-llm-api) · [3. Prompt injection and LLM application security](/en/posts/prompt-injection-va-bao-mat-ung-dung-llm) · [4. Reviewing AI-written code](/en/posts/duyet-code-ai-viet) · [5. RAG with pgvector](/en/posts/rag-postgresql-pgvector) · [6. Hybrid search](/en/posts/tim-kiem-lai-full-text-vector-rerank) · [7. Observability for LLM calls](/en/posts/observability-cho-llm-call) · [8. Evaluating LLM output](/en/posts/danh-gia-output-llm) · [9. Tool calling and agents](/en/posts/goi-tool-va-agent-trong-backend) · **10. An AI-agent-friendly codebase**

:::summary
An agent knows only what is written in the repo and what a machine reports back. Put build commands, test commands and the folder layout in AGENTS.md. Turn mandatory conventions into tests so the build fails by itself, because advice in a file sometimes gets ignored. Aim for module tests under 60 seconds.
:::

::::sheet
### What a coding agent needs
| Need | Where to put it |
| --- | --- |
| Build, test, run-locally commands | AGENTS.md |
| Mandatory conventions | ArchUnit, linters, tests |
| Fast feedback | Module tests under 60 seconds |
| Knowing where to edit | Packages by feature, clear names |
| Forbidden actions | Hooks, permissions, branch protection |

### The AGENTS.md instruction file
AGENTS.md is a README for agents, read by Codex, Copilot coding agent, Cursor and Gemini CLI. The file closest to the edited directory takes priority. Claude Code reads it when the repo has no CLAUDE.md, or when CLAUDE.md has the line `@AGENTS.md`.

### Choosing AGENTS.md, a test or a hook
- General guidance goes in AGENTS.md
- Mandatory conventions become tests
- Forbidden actions are blocked by hooks and permissions
- Anything needing judgment goes to a human reviewer

### Remember
- Keep AGENTS.md short; Claude Code advises under 200 lines.
- Turn a review comment into a test the third time you write it.
- Error messages should give a reason and a fix.
### Interview points
- How do you make a codebase agent-friendly? → Make tests fast and check conventions with tests.
- Is AGENTS.md enough? → No, because nothing forces the agent to follow it.
- How do you measure it? → Track agent PRs merged without changes, and test time.
### Common mistakes
- AGENTS.md runs to 800 lines because it copies the README.
- A ban is written only in AGENTS.md and nothing blocks the action.
- Flaky tests lead the agent to disable tests so CI passes.
::::

A team handed a coding agent 60 tickets in one month. 24 PRs were sent back, for the same reasons over and over: controllers calling repositories directly, `LocalDateTime.now()` all over the place, `@Disabled` on tests that failed. The reviewers were annoyed, since everyone on the team knows these things.

The agent doesn't. It has what is in the repo and what the machine prints when it runs a command. Someone in their first week at the company lacks exactly the same information, but they can turn to the person next to them and ask. The agent guesses and carries on.

## Writing an AGENTS.md for coding agents

Start with an `AGENTS.md` at the root of the repo. Think of it as a README for agents. Codex, Copilot coding agent, Cursor and Gemini CLI all read it. Claude Code reads it too when the repo has no `CLAUDE.md`; if you already have one, add the line `@AGENTS.md` to it.

```text
## Commands
- Unit tests for one module: ./mvnw -q -pl order test   (≈ 20 s)
- Everything before a PR: ./mvnw verify                 (≈ 4 min)
## Architecture
- web -> service -> persistence; ArchitectureTest checks it.
- Time comes from an injected Clock, never now().
## When a test fails
- Don't add @Disabled or retries; report back with the log.
```

The most useful part is the test command with its running time. Once the file is written, go to a clean machine and type every command in it. A wrong command here costs the agent more time than a missing one.

Keep it short. Claude Code advises staying under 200 lines, because agents follow long files less reliably. Documentation for one module can stay in that module, with a single line here pointing to it.

## Checking architecture conventions with ArchUnit tests

AGENTS.md is only advice. Claude Code's own documentation says plainly that the file is context and nothing enforces it. Tell the agent "controllers don't call repositories" and most of the time it does as told, but sooner or later it will miss one.

So when a convention can be checked automatically, write it as a test. In Java, ArchUnit turns architecture conventions into ordinary JUnit tests:

```java
@AnalyzeClasses(packages = "com.shop", importOptions = ImportOption.DoNotIncludeTests.class)
class ArchitectureTest {
    @ArchTest
    static final ArchRule controllersGoThroughServices =
        noClasses().that().resideInAPackage("..web..")
            .should().dependOnClassesThat().resideInAPackage("..persistence..")
            .because("controllers call services, not repositories (AGENTS.md: Architecture)");

    @ArchTest
    static final ArchRule noSystemClock =
        noClasses().should().callMethod(LocalDateTime.class, "now")
            .because("inject java.time.Clock so tests control time");

    @ArchTest
    static final ArchRule featuresAreIndependent =
        slices().matching("com.shop.(*)..").should().beFreeOfCycles();
}
```

The text in `because(...)` appears in the failure message, so write it as an instruction for the fix. An agent that reads "inject java.time.Clock" knows what to do on the next run. The second rule only catches `LocalDateTime.now()` without arguments; if your code also uses `Instant.now()` or `LocalDate.now()`, add rules for those.

Switch these on in an old repo and you will almost certainly see a lot of violations. `FreezingArchRule` records the violations you already have and reports only new ones, so you can clean up the rest gradually. TypeScript has dependency-cruiser and Python has import-linter for the same job.

Whether a function name is clear or the business logic is right still takes a human reader. But when you write the same comment for the third time and a machine could check it, make it a test. The agent can write the rule for you, as long as you see it fail on a piece of bad code before you trust it.

## Blocking risky actions with hooks, permissions and branch protection

If the agent edits a migration that has already run, reads `.env` or pushes straight to `main`, hearing about it from CI is too late. Block these with hooks, with the permissions you give the agent, and with branch protection.

## Making tests fast enough for the agent to fix its own errors

The full suite of the team from the beginning took 14 minutes, so the agent ran only the tests for the file it had just changed and opened the PR. Its working loop looks like this:

```mermaid
flowchart LR
  C["Read context<br/>AGENTS.md, sample code"] --> E["Edit code"]
  E --> F["Machine feedback<br/>compile, tests, ArchUnit"]
  F -->|red, with a reason| E
  F -->|green| P["Open a PR"]
```

The faster the feedback comes back, the more the agent fixes on its own before you have to read the PR. Aim for module tests under 60 seconds. Separating unit tests from integration tests, sharing one set of Testcontainers across the suite and removing every `Thread.sleep` usually gets you most of the way.

Flaky tests, the ones that pass and fail at random, do more harm than slow ones. After a few reruns that turn green, people and agents alike conclude that failing tests can be ignored, and `@Disabled` starts showing up in PRs.

After a month, look at two numbers: what share of the agent's PRs were merged without changes, and how many seconds one module's tests take. To put these checks in a pipeline, see [CI/CD for Spring Boot backends](https://steelreed.com/en/posts/ci-cd-pipeline-cho-backend/).

## Exercises

### Exercise 1: Choose what belongs in AGENTS.md

The AI drafted a five-line AGENTS.md for you. Which lines stay, which become a test, and which do you delete?

```text
1. Always write clean, maintainable code.
2. Run one module's unit tests: ./mvnw -q -pl order test (≈ 20 s).
3. Never call a repository from a controller.
4. Staging DB: postgres://admin:S3cret@10.0.3.7/shop
5. Before changing the payment flow, read payment/README.md.
```

::::deep[Solution 1]
1. Delete. It can't be checked and doesn't change what the agent does.
2. Keep. This is the line an agent needs most, and it comes with a running time.
3. Keep a short line and add an ArchUnit rule. If you write "never", there should be a test for it.
4. Delete it now and change the password: it is already in the Git history, so removing the line isn't enough. Write "get the staging connection from the vault" instead.
5. Keep. One line pointing to the payment document keeps this file short, with no need to copy the whole thing in here.
::::

### Exercise 2: Fix a flaky test using LocalDateTime.now() and Thread.sleep

For two weeks, 30% of the agent's PRs fail CI in `OrderExpiryTest`, and a rerun passes. In the last three PRs the agent added `@RetryingTest(3)` or `@Disabled` and wrote "flaky test, unrelated". The test uses `LocalDateTime.now()` and `Thread.sleep(1000)`. What is the cause, what do you do in the next 15 minutes, and what is the real fix?

::::deep[Solution 2]
The test relies on the real clock and one second of sleep. On a busy CI machine one second isn't enough, so it fails at random. The agent can't tell that from a real failure and picks the quickest way to make CI pass.

In the next 15 minutes, send back the PRs that add `@Disabled` or retries, and open an issue saying this test is flaky so nobody else wastes time on it.

For the real fix, inject a `Clock` into the code that works out order expiry, use `Clock.fixed(...)` in the test and move time forward yourself, and drop `Thread.sleep`. Then add the `noSystemClock` rule, make CI fail when a PR adds `@Disabled` without an issue link, and put a line in AGENTS.md: "report unrelated red tests, don't disable them".
::::

## Useful phrases for interviews

- "An agent is only as good as its feedback loop."
- "Our coding agent opens about ten PRs a day."
- "The layering rule is an architecture test, not a review comment."
- "Flaky tests teach agents to disable tests."
- "Hooks are guardrails; AGENTS.md is guidance."
- "Keep the context file short and specific."
- "Injecting a Clock made the expiry test deterministic."
