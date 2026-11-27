---
title: "An AI-agent-friendly codebase: AGENTS.md, fast tests, machine-checked conventions"
description: "An agent codes only as well as its feedback loop: build and test commands written down in AGENTS.md, module tests under a minute, architecture conventions checked by ArchUnit instead of review comments, clear module boundaries. Which rule goes where."
date: 2026-11-27
area: oop-design
level: mid
kind: concept
series: backend-advanced
tags: [ai-agent, agents-md, archunit, fast-feedback, developer-experience, clean-code]
coverIcon: "lucide:bot"
---

> **Backend in the AI era** series: [1. Calling an LLM from the backend](/en/posts/goi-llm-tu-backend) · [2. LLM API cost and latency](/en/posts/chi-phi-va-do-tre-llm-api) · [3. Prompt injection and LLM application security](/en/posts/prompt-injection-va-bao-mat-ung-dung-llm) · [4. Reviewing AI-written code](/en/posts/duyet-code-ai-viet) · [5. RAG with pgvector](/en/posts/rag-postgresql-pgvector) · [6. Hybrid search](/en/posts/tim-kiem-lai-full-text-vector-rerank) · [7. Observability for LLM calls](/en/posts/observability-cho-llm-call) · [8. Evaluating LLM output](/en/posts/danh-gia-output-llm) · [9. Tool calling and agents](/en/posts/goi-tool-va-agent-trong-backend) · **10. An AI-agent-friendly codebase**

:::summary
```mermaid
flowchart LR
  C["Read context<br/>AGENTS.md, sample code"] --> E["Edit code"]
  E --> F["Machine feedback<br/>compile, tests, ArchUnit"]
  F -->|red, with a reason| E
  F -->|green| P["Open a PR"]
```

- An agent loops "read, edit, run checks, edit again"; a fast, clear loop gives good code, a slow or silent one makes the agent guess.
- AGENTS.md records build and test commands, structure and conventions; short, specific, checkable.
- Mandatory rules go in **automated checks** (ArchUnit, linters, tests); AGENTS.md is only context the agent may skip.
- Module tests run in under 60 seconds and aren't flaky; no agent runs a 14-minute suite after every edit.
- Error messages say how to fix: `because("controllers go through services")` helps people and agents alike.

**Read on if:** your team already uses a coding agent and its PRs keep coming back for "wrong conventions", or you're writing your repo's first AGENTS.md.
:::

::::sheet
### What an agent needs
| Need | Where it lives |
| --- | --- |
| Build, test, run-locally commands | AGENTS.md |
| Mandatory conventions | ArchUnit, linters, tests |
| Fast feedback | module tests < 60 s |
| Knowing where to edit | package by feature, clear names |
| Forbidden actions | hooks, permissions, CI |

### AGENTS.md
An open format, "a README for agents". Codex, Copilot coding agent, Cursor, Gemini CLI and others read it; the file closest to the edited directory wins. Claude Code reads AGENTS.md when the repo has no CLAUDE.md, or imports it with `@AGENTS.md`.

### Which rule goes where
- Needs context, flexible → AGENTS.md
- Must always hold → automated check
- Must never happen → hooks, permissions, CI block it
- Needs judgment → human review

### Remember
- Keep context files short (Claude Code advises < 200 lines per file).
- A review comment repeated 3 times becomes a check.
- Error messages carry a reason and a fix.
### Interview points
- How do you make a codebase agent-friendly? → Fast feedback, machine-checked conventions.
- Is AGENTS.md enough? → No; it's context, not law.
- Measuring it? → Share of agent PRs merged without changes, test loop time.
### Common mistakes
- An 800-line AGENTS.md copied from the README.
- "Never do X" rules that live only in a context file.
- Flaky tests leading the agent to disable tests to go green.
::::

## 1. The real problem

The team gave a coding agent 60 tickets in a month. 40% of its PRs came back: controllers calling repositories directly, `LocalDateTime.now()` everywhere, `@Disabled` added to red tests. All three conventions were things "everyone on the team knows". The test suite takes 14 minutes, so the agent only ran the tests for the files it touched.

## 2. Why agents get "everyone knows" things wrong

**Key idea:** an agent only knows what's written down or what a machine reports. A convention that lives in a reviewer's head doesn't exist for the agent.

```mermaid
flowchart TB
  K["Team convention"] --> H["In the reviewer's head"]
  K --> D["In AGENTS.md"]
  K --> A["In an automated check"]
  H --> H2["Agent doesn't know.<br/>Caught in review, costs a round"]
  D --> D2["Agent usually follows,<br/>sometimes skips"]
  A --> A2["Red as soon as tests run.<br/>Agent fixes it itself"]
```

A coding agent works in a loop: read context, edit, compile and test, read errors, edit again. Its quality is bounded by three properties of that loop:

| Factor | Good | Bad |
| --- | --- | --- |
| Context | commands, structure, sample code written down | "ask Nam", an outdated wiki |
| Feedback speed | module tests in 30–60 s | 14 minutes, the agent skips them |
| Error clarity | "controllers must not depend on persistence: go through a service" | a red test with no message, flakiness |

A new hire hits the same three problems; an agent just exposes them faster.

## 3. Mental model

**Key idea:** put each rule at the **cheapest level that is still reliable enough**: context for things to understand, checks for things that must always hold, hard blocks for things that must never happen.

| Where | Use when | Don't use when |
| --- | --- | --- |
| AGENTS.md | build/test commands, directory structure, naming conventions, "to change feature X look at package Y" | mandatory rules whose violation is a serious bug |
| Automated checks (ArchUnit, Checkstyle, Error Prone, tests) | architecture invariants, banned APIs, formatting | rules needing judgment ("readable function names") |
| Hooks, permissions, branch protection | don't edit applied migrations, don't read `.env`, don't push straight to `main` | style suggestions |
| Human review | design, business logic, trade-offs | anything a machine can check |

Promotion rule: the third time a review comment repeats, write it as a check. The Claude Code docs say it plainly: CLAUDE.md is context, not enforced configuration; to block an action regardless of what the agent decides, use a hook.

## 4. In Java

**Key idea:** ArchUnit turns architecture conventions into unit tests that run in seconds, with a reason the agent can act on.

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
            .because("inject java.time.Clock so tests can control time");

    @ArchTest
    static final ArchRule featuresAreIndependent =
        slices().matching("com.shop.(*)..").should().beFreeOfCycles()
            .because("each feature can be changed independently");
}
```

Other languages: TypeScript uses dependency-cruiser or eslint-plugin-boundaries; Python has import-linter; Go uses `go vet`, golangci-lint and `internal/` directories. Checked against agents.md and the Claude Code memory docs.

::::deep[A sample AGENTS.md for a Spring Boot service]

```markdown
# AGENTS.md

## Commands
- Build + test one module: `./mvnw -q -pl order -am verify` (≈ 45 s)
- Unit tests + ArchUnit only: `./mvnw -q -pl order test` (≈ 20 s)
- Integration tests need Docker (Testcontainers): `./mvnw -q -pl order verify -Pit`
- Format before committing: `./mvnw spotless:apply`

## Structure
- Package by feature: `com.shop.order`, `com.shop.payment`; inside each: `web`, `service`, `persistence`.
- Examples to imitate: `order/web/OrderController.java`, `order/service/PlaceOrderService.java`.

## Conventions (checked by ArchitectureTest, Spotless)
- Controllers call services; never repositories.
- Time comes from an injected `Clock`.
- Money is a `long` in VND, never `double`.

## Don't
- Don't edit files in `db/migration` that already exist on `main`; add a new file.
- Don't add `@Disabled`; fix a red test or ask.
```

- Every line is specific and checkable. "Write clean code" helps nobody; "controllers don't call repositories" does.
- Note each command's running time so the agent picks the fast one when iterating.
- Multi-module repos: one AGENTS.md per module; per agents.md, the file closest to the edited directory wins, and explicit chat instructions override everything.
- Claude Code: reads AGENTS.md when there's no CLAUDE.md in the working directory or its parents (since v2.1.277); in a repo that already has CLAUDE.md, add an `@AGENTS.md` line to import it. The docs advise keeping each file under 200 lines: long files cost context and are followed less reliably.
::::

::::deep[Fast feedback: module tests under 60 seconds]
| Step | Effect |
| --- | --- |
| A one-module command (`-pl order -am`), written in AGENTS.md | no full monorepo build |
| Plain unit tests without a Spring context for logic; slice tests for web, JPA | seconds instead of minutes (see [Slice tests and Testcontainers](/en/posts/test-spring-boot-slice-va-testcontainers)) |
| One shared Spring context for integration tests (same config, no scattered `@MockBean`) | the context cache hits, startup happens once |
| Testcontainers started once per JVM, a separate `-Pit` profile | the default command needs no Docker |
| An injected `Clock`, no `Thread.sleep` | deterministic, non-flaky tests |
| Assertion messages with context (`as("order %s", id)`) | the agent reads the failure and knows what to fix |

Flaky tests are especially harmful with agents: an agent can't tell "I broke it" from "the test is flaky", and tends to "fix" it with retries or `@Disabled`. Track the flaky rate in CI ([CI/CD for the backend](/en/posts/ci-cd-pipeline-cho-backend)) and fix flakes like bugs.
::::

::::deep[Module boundaries and code that reads well for agents]
- **Package by feature** ([DDD and package structure](/en/posts/ddd-va-cau-truc-package)): an agent changing the refund feature only needs to read `com.shop.refund`, not skim ten giant `service` packages.
- **Names that state intent** and short functions ([Code that reads well for people and AI](/en/posts/clean-code-dat-ten-ham-va-luong-dieu-khien)): agents find code by name; `process()` or `handle2()` forces them to read everything.
- **One way to do one thing**: with three HTTP client libraries in the repo, the agent picks one at random.
- **Types instead of comments**: `Money` and `OrderId` instead of `long` and `String`; the compiler catches what the agent would have to remember.
- Measure: share of agent PRs merged without changes, CI rounds per PR, test loop time. Review PRs following [Reviewing AI-written code](/en/posts/duyet-code-ai-viet).
::::

## 5. Working with AI

**Key idea:** the agent can draft AGENTS.md and ArchUnit rules from the codebase; you decide which rules are law and which are hints, and cut the file down.

**Hand to the AI:** scanning the repo for build/test commands and their running times, a draft AGENTS.md, turning recurring review comments into ArchUnit rules, finding flaky tests from CI history.

**Check yourself in AI-written code:**

- [ ] Every command in AGENTS.md really runs on a clean machine, with accurate timings.
- [ ] No generic sentences ("write clean code", "follow best practices").
- [ ] Every "always" or "never" rule has a matching automated check, or a stated reason why not yet.
- [ ] ArchUnit rules have a `because(...)` saying how to fix.
- [ ] New rules pass on the current code, or have an approved list of exceptions (`FreezingArchRule`).
- [ ] No secrets or sensitive internal URLs in the context file.
- [ ] The file stays under about 200 lines.

**Sample prompt:**

```text
Read this repo and the last 30 PRs with review comments.
1. List the build/test commands per module and measure their running time.
2. Group review comments repeated ≥ 3 times into rules.
3. For each rule: propose an ArchUnit/Checkstyle rule or just an AGENTS.md line, with reasons.
4. Draft an AGENTS.md under 80 lines, only specific, checkable sentences.
```

## 6. Exercises for the AI era

**Key idea:** train judgment: pick which lines stay in AGENTS.md, choose where a rule lives, read an incident where the agent disables tests.

### Exercise 1: Choose among the AI's proposals

The AI drafted an AGENTS.md with five lines. For each: keep it, turn it into an automated check, or delete it? Why?

```text
1. Always write clean, maintainable code.
2. Run one module's unit tests: ./mvnw -q -pl order test (≈ 20 s).
3. Never call a repository from a controller.
4. Staging DB: postgres://admin:S3cret@10.0.3.7/shop
5. Before changing the payment flow, read payment/README.md.
```

::::deep[Solution to Exercise 1]
- **1, delete**: not specific, not checkable, wastes context.
- **2, keep**: exactly what the agent needs most, with its running time.
- **3, keep as one short line and add an ArchUnit rule**: a "never" rule must be machine-checked; the AGENTS.md line only explains why.
- **4, delete now and rotate the password**: a secret in the repo, readable by every agent and person. Write "get the staging connection from the vault" if needed.
- **5, keep**: points to detailed context without stuffing it all into the main file.
::::

### Exercise 2: Choose where a rule lives

The rule: "don't edit Flyway migrations that already exist on `main`". The AI proposes (A) one line in AGENTS.md; or (B) a CI step that compares `db/migration` files existing on `main` and fails if their content changed, plus an agent hook blocking edits in that directory. Choose, and say what would change your mind.

::::deep[Solution to Exercise 2]
Choose **B**, and still keep one line in AGENTS.md so the agent knows what to do instead (add a new migration file). Editing an applied migration makes Flyway report a checksum mismatch in environments that ran it, or worse, new and old environments end up with different schemas. Serious consequences need a hard block; a context file is only a reminder.

Change your mind when the project is at an early stage with no environment beyond dev machines and the team accepts squashing migrations; one AGENTS.md line is enough until the first release.
::::

### Exercise 3: Read an incident

Over two weeks, 30% of the agent's PRs fail CI in `OrderExpiryTest`; a rerun goes green. In the last three PRs the agent added `@RetryingTest(3)` or `@Disabled` to this test, described as "flaky test, unrelated to the change". The test uses `LocalDateTime.now()` and `Thread.sleep(1000)`. Diagnose, what to do in 15 minutes, root fix.

::::deep[Solution to Exercise 3]
The test depends on the real clock and a sleep; on a busy CI machine one second isn't enough, or a minute boundary changes the result. The agent can't tell flakiness from a real failure, so it picks the cheapest way to green: switch the test off.

15 minutes: reject the PRs adding `@Disabled`/retries; record the test as a known flake in an issue. Root fix: inject a `Clock`, use `Clock.fixed(...)` in the test and advance time by hand, drop `Thread.sleep`. Add the `noSystemClock` ArchUnit rule from section 4, and a CI check failing any PR that adds `@Disabled` without an issue link. Add to AGENTS.md: "if an unrelated test is red, report it, don't disable it".
::::

## Remember

- [ ] Explain why an agent's quality depends on its feedback loop.
- [ ] Write a short, specific AGENTS.md with commands and running times.
- [ ] Put each rule at the right level: context, automated check, hard block, human review.
- [ ] Write ArchUnit rules with `because` for architecture conventions.
- [ ] Get module tests under 60 seconds and free of flakes.
- [ ] Review AI-drafted AGENTS.md files and rules with the checklist in section 5.

## References

- [AGENTS.md](https://agents.md/) (the format, closest file wins, supported tools; stewarded by the Agentic AI Foundation under the Linux Foundation)
- [Claude Code: How Claude remembers your project](https://code.claude.com/docs/en/memory) (AGENTS.md, CLAUDE.md as context, under 200 lines, hooks to block)
- [ArchUnit User Guide](https://www.archunit.org/userguide/html/000_Index.html)

Related: [Code that reads well for people and AI](/en/posts/clean-code-dat-ten-ham-va-luong-dieu-khien), [CI/CD for a Spring Boot backend](/en/posts/ci-cd-pipeline-cho-backend), [DDD and package structure](/en/posts/ddd-va-cau-truc-package).

## Useful phrases for interviews

- "An agent is only as good as its feedback loop."
- "Our coding agent opens about ten PRs a day."
- "The layering rule is an architecture test, not a review comment."
- "Flaky tests teach agents to disable tests."
- "Hooks are guardrails; AGENTS.md is guidance."
- "Keep the context file short and specific."
- "Injecting a Clock made the expiry test deterministic."
