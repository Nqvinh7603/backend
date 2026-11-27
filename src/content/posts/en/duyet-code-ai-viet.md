---
title: "Reviewing AI-written code: a risk-based checklist and automated checks"
description: "AI-written PRs are long, confident and plausible. How to let machines catch what machines can (compiling, tests, ArchUnit, mutation testing, dependency scans) and keep humans on invariants, permissions, migrations and failure behaviour; with a checklist by risk level."
date: 2026-11-27
area: devops-tooling
level: senior
kind: concept
series: backend-advanced
tags: [code-review, ai-generated-code, archunit, mutation-testing, static-analysis, pull-request]
coverIcon: "lucide:scan-eye"
---

> **Backend in the AI era** series: [1. Calling an LLM from the backend](/en/posts/goi-llm-tu-backend) · [2. LLM API cost and latency](/en/posts/chi-phi-va-do-tre-llm-api) · [3. Prompt injection and LLM application security](/en/posts/prompt-injection-va-bao-mat-ung-dung-llm) · **4. Reviewing AI-written code** · [5. RAG with pgvector](/en/posts/rag-postgresql-pgvector) · [6. Hybrid search](/en/posts/tim-kiem-lai-full-text-vector-rerank) · [7. Observability for LLM calls](/en/posts/observability-cho-llm-call) · [8. Evaluating LLM output](/en/posts/danh-gia-output-llm) · [9. Tool calling and agents](/en/posts/goi-tool-va-agent-trong-backend) · [10. An AI-agent-friendly codebase](/en/posts/codebase-than-thien-voi-ai-agent)

:::summary
```mermaid
flowchart LR
  P["AI-written PR"] --> G["Machine gates: compile, test, ArchUnit, scans"]
  G --> R["Risk triage"]
  R -- "low" --> L["Skim review"]
  R -- "high: money, permissions, migrations" --> H["Line-by-line human review"]
```

- AI makes writing code cheap, not checking it; the reviewer still owns whatever gets merged.
- Let machines catch what they can: compiling, tests, architecture rules, mutation testing, dependency and secret scans.
- Review by risk, not by line count: money, permissions, data, migrations and concurrency get read line by line.
- AI-written tests tend to re-check what the AI believed; mutation testing tells you whether they catch bugs.
- If a PR is too big, ask for a split: mechanical renames, characterization tests of current behaviour, the logic change.

**Read on if:** your team already lets agents open PRs, or you catch yourself approving a 1,000-line PR in 10 minutes.
:::

::::sheet
### Why it's hard
- AI code looks plausible and the PR description is confident
- Tests written by the same AI tend to re-check the implementation
- The bugs sit outside the diff: invariants, permissions, migrations

### Machines do
- Compile, tests, linters, ArchUnit
- Mutation testing (PIT) on changed code
- Dependency, secret and migration scans

### Humans do
- Business invariants and permission boundaries
- Migrations, rollback, running on many instances
- Failure behaviour and irreversible actions

### Interview points
- How do you review a 1,400-line AI PR? → Machine gates first, split it, read the high-risk areas closely.
- Are green tests enough? → No; mutation testing measures whether tests catch bugs.
::::

## 1. The real problem

An agent opens a 1,400-line PR, "refactor the refund service, no behaviour change", with 212 green tests. The reviewer approves after 9 minutes. The next week, 37 orders are refunded yet still "paid": while splitting a method, `@Transactional` moved to a method called internally.

## 2. Why it's hard to review

**Key idea:** AI-written code fails in ways that look right: clean syntax, good names, green tests; the bugs are in invariants, permissions and failure behaviour, which the diff doesn't show.

```mermaid
flowchart TB
  D["1,400-line diff"] --> M["Machines can catch"]
  D --> N["Only humans can catch"]
  M --> M1["Non-existent methods, architecture violations, vulnerable dependencies"]
  N --> N1["Broken invariants, missing permission checks, incompatible migrations"]
```

| Common AI mistake | Example | Can a machine catch it |
| --- | --- | --- |
| Invented APIs or libraries | calling a method that doesn't exist; adding a package named like a real one | the compiler catches the method; an unknown package needs dependency review |
| Tests that re-check the implementation | assert exactly what the mock returns | mutation testing catches it |
| Behaviour change inside a "refactor" | a lost transaction, a different validation order | characterization tests written beforehand; humans |
| Missing permission check | load an order by id without checking the owner | partly; mostly humans |
| Architecture drift | a controller calling a repository directly | ArchUnit |
| Dangerous migration | renaming a column in one step during a rolling deploy | migration linting partly; humans |
| Swallowed errors | `catch (Exception e) {}` | linters |

Go, TypeScript and Python split the same way between what machines check and what humans check.

## 3. Mental model

**Key idea:** triage a PR by risk before reading it; machines own the repetitive part, humans own what can't be undone.

High-risk areas: money, permissions and authentication, personal data, migrations, concurrency, public APIs, security configuration. The reviewer owns business invariants, permission boundaries, the rollback path, and behaviour on many instances.

| Review style | Use when | Don't use when |
| --- | --- | --- |
| Skim, relying on machine gates | tests, docs, local refactors with characterization tests | the PR touches a high-risk area |
| Line by line | files in high-risk areas | all 1,400 lines: tiring and things get missed |
| Ask for a split | mechanical renames mixed with logic changes | generated changes (renames done by the IDE) |
| Mutation testing on the diff | important logic with AI-written tests | the whole repo on every PR (slow) |
| AI first-pass review | summarising the diff, finding common bugs | replacing a human sign-off on high-risk areas |

Small PRs get reviewed more carefully; the numbers and process are in [Effective code review](/en/posts/code-review-hieu-qua).

## 4. In Java

**Key idea:** turn conventions into tests that run in CI, so an agent can read the failure and fix it, and humans don't repeat them in every review.

```java
@AnalyzeClasses(packages = "com.shop")
class ArchitectureTest {

    @ArchTest
    static final ArchRule web_does_not_use_repositories =
            noClasses().that().resideInAPackage("..web..")
                    .should().dependOnClassesThat().resideInAPackage("..repository..");

    @ArchTest // keep @Transactional off internal methods, where the proxy is easily bypassed
    static final ArchRule transactional_only_on_public_service_methods =
            methods().that().areAnnotatedWith(Transactional.class)
                    .should().bePublic()
                    .andShould().beDeclaredInClassesThat().resideInAPackage("..service..");

    @ArchTest
    static final ArchRule no_field_injection =
            noFields().should().beAnnotatedWith(Autowired.class);
}
```

The second rule doesn't prove every self-invocation bug away, but it blocks the most common form. Other languages: dependency-cruiser or eslint-plugin-boundaries for TypeScript, import-linter for Python, `go vet` plus custom linters for Go. The architecture these rules protect is in [Layered, hexagonal and clean architecture](/en/posts/kien-truc-layered-hexagonal-clean).

::::deep[Machine gates in CI for AI-written PRs]

| Gate | Catches | Example tools |
| --- | --- | --- |
| Compile, tests | invented methods, behaviour already covered by tests | `mvn verify` |
| Architecture rules | layer violations, field injection, misplaced `@Transactional` | ArchUnit |
| Linters, static analysis | swallowed errors, complexity, nulls | Sonar, Error Prone, SpotBugs |
| Mutation testing on the diff | tests that catch nothing | PIT (`pitest-maven`), scoped to the changed packages |
| Dependency scanning | vulnerable libraries, unknown packages | Dependabot, OWASP Dependency-Check, dependency review |
| Secret scanning | keys and passwords in code | gitleaks |
| Migration linting | long table locks, incompatible changes | squawk (PostgreSQL) |

Mutation testing makes small changes to the code (turning `>` into `>=`, removing a call) and reruns the tests: if they stay green, they don't check that. For AI-written tests, the surviving-mutant rate is a more honest number than line coverage.

```xml
<plugin>
  <groupId>org.pitest</groupId>
  <artifactId>pitest-maven</artifactId>
  <version>${pitest.version}</version>
  <dependencies>
    <dependency>
      <groupId>org.pitest</groupId>
      <artifactId>pitest-junit5-plugin</artifactId>
      <version>${pitest-junit5.version}</version>
    </dependency>
  </dependencies>
  <configuration>
    <targetClasses><param>com.shop.refund.*</param></targetClasses>
    <mutationThreshold>70</mutationThreshold>
  </configuration>
</plugin>
```

Run `mvn test-compile org.pitest:pitest-maven:mutationCoverage` for the important packages; take the latest versions of both plugins from Maven Central.
::::

::::deep[A PR description for AI-written changes]

Ask the agent (or whoever opens the PR) to fill in this template; a missing section is a sign the PR isn't ready.

```text
Source: which agent/tool, for which issue
Behaviour change: yes / no. If "no": which characterization tests prove it?
Risk areas touched: money, permissions, personal data, migrations, concurrency, public API
Migration: compatible with the running version? How do we roll back?
How it was checked: commands run, results
What a human must read closely: files and lines
```

- Before a large refactor, write **characterization tests** that record current behaviour, merge them separately, and only then let the agent refactor. Those tests are the evidence for "no behaviour change".
- Do bulk renames with the IDE's refactoring, not with AI: the IDE doesn't make things up.
- How to write comments and resolve disagreements between reviewer and author is in [Code review: disagreements and sample reviews](/en/posts/code-review-bat-dong-va-review-mau).
::::

::::deep[A codebase that people and agents can review]

- Agents repeat the conventions they see. Conventions written in the file agents read (`AGENTS.md`, `CLAUDE.md`) and enforced by machines make AI code right the first time; conventions that live only in the reviewer's head come back in every PR. See [Readable code for people and AI](/en/posts/clean-code-dat-ten-ham-va-luong-dieu-khien).
- The concurrency bugs AI tends to write, with their own checklist, are in [Race conditions, volatile and deadlocks](/en/posts/race-condition-volatile-deadlock).
- AI-written LLM integrations have a checklist on retries and timeouts in [part 1](/en/posts/goi-llm-tu-backend); LLM tools have a permission checklist in [part 3](/en/posts/prompt-injection-va-bao-mat-ung-dung-llm).
::::

## 5. Working with AI

**Key idea:** use AI for the first review pass and for characterization tests; keep the decision on high-risk areas with a human.

**Hand to the AI:** summarising the diff by risk area, listing behaviour changes, writing characterization tests before a refactor.

**Check yourself in AI-written code:**

- [ ] Machine gates are green: compile, tests, ArchUnit, linters, dependency and secret scans.
- [ ] A "no behaviour change" PR has characterization tests written and merged before the refactor.
- [ ] Mutation testing on the changed code leaves no important mutants alive.
- [ ] Every data access checks permissions by the caller, not by an id the client sent.
- [ ] Transactions, locks and idempotency survive methods being split or merged.
- [ ] Migrations are compatible with the running version and have a rollback path.
- [ ] No new dependency whose name, origin and licence nobody checked.

**Sample prompt:**

```text
This is the diff of a PR described as "refactor, no behaviour change".
1. List every change that could alter behaviour: transactions, validation order, error handling, defaults, queries.
2. For each item, write a test that would fail if the behaviour changed.
3. Mark which files touch money, permissions, personal data, migrations or concurrency.
Don't change the code. Don't conclude "safe" until there's a test for each item in 2.
```

## 6. Exercises for the AI era

**Key idea:** train judgment: find the behaviour change in a "refactor", choose how to handle a huge PR, read an incident caused by a migration.

### Exercise 1: Review a "no behaviour change" refactor

The old version had `@Transactional` on `public void refund(long orderId)`. The AI split it as below, described as "just extracted a method for readability, no behaviour change". Find the bug, name a test that proves it, then fix it.

```java
public void refund(long orderId) {
    Order order = orders.findById(orderId).orElseThrow();
    validate(order);
    applyRefund(order);
}

@Transactional
void applyRefund(Order order) {
    payments.reverse(order.paymentId());
    order.markRefunded();
    orders.save(order);
}
```

::::deep[Solution to Exercise 1]
- `refund` calls `applyRefund` through `this`, not through Spring's proxy, so `@Transactional` has no effect (self-invocation). `refund` no longer has a transaction either. A failure in `save` after `reverse` leaves the money refunded while the order is still "paid".
- Test: an integration test where `orders.save` throws (a constraint violation, say) and asserts the earlier changes were rolled back; or assert `TransactionSynchronizationManager.isActualTransactionActive()` inside `applyRefund`.
- Fix: put `@Transactional` back on the public `refund`. The ArchUnit rule in section 4 fails immediately on the non-public method.
- Senior note: calling the payment gateway inside a database transaction is a separate risk (holding a connection while waiting on the network); refunds need an idempotency key so a retry doesn't refund twice ([Idempotency](/en/posts/idempotency-trong-he-thong-phan-tan)).
::::

### Exercise 2: Pick one of three ways to handle a 1,400-line PR

Three options: **(a)** approve because 212 tests are green. **(b)** Have another AI review it and approve if it says fine. **(c)** Ask for three PRs (IDE renames, characterization tests of the old behaviour, the logic change) and read the money-related files closely. Pick one and rule out the others with reasons.

::::deep[Solution to Exercise 2]
Pick **(c)**. Rule out (a): green tests only say the existing tests don't fail; tests written by the same agent can re-check the very bug. Rule out (b): an AI review is useful as a first pass but tends to miss the same kinds of bugs as the AI that wrote the code, and it isn't accountable for money.

With (c), the rename PR barely needs reading, the characterization-test PR is merged first as the baseline, and the logic PR is small enough to read the refund part line by line.
::::

### Exercise 3: Read an incident after a deploy

After merging an agent-written PR, a rolling deploy starts. For the first 4 minutes, 50% of requests fail with 500 and the log `column "phone" does not exist`, only on old-version pods. The PR's migration: `ALTER TABLE customer RENAME COLUMN phone TO phone_number;`. Diagnose it, say what you do in 15 minutes, and how you fix the root cause.

::::deep[Solution to Exercise 3]
- Diagnosis: the migration isn't backward compatible. It runs when the first new pod starts, while old-version pods still read the `phone` column, so errors last until every old pod is replaced.
- 15 minutes: rolling back the application doesn't help because the column is already renamed. The quick options: let the deploy finish (new pods read the right column), or add the `phone` column back temporarily with a compensating migration if you must return to the old version.
- Root fix: expand and contract across several deploys: add the new column, write both, backfill, switch reads, and only then drop the old column ([Deployment strategies](/en/posts/chien-luoc-deploy-rolling-blue-green-canary)). Add migration linting that blocks `RENAME COLUMN` and `DROP COLUMN` without an approval label.
::::

## Remember

- [ ] Explain why AI-written code is harder to review than human code of the same length.
- [ ] Set up machine gates in CI: tests, ArchUnit, mutation testing, dependency, secret and migration scans.
- [ ] Triage a PR by risk and know which parts must be read line by line.
- [ ] Require characterization tests before any "no behaviour change" refactor.
- [ ] Spot self-invocation losing `@Transactional` and migrations that aren't backward compatible.
- [ ] Use AI for the first review pass with the checklist in section 5, keeping the final decision human.

References (checked November 2026): [ArchUnit User Guide](https://www.archunit.org/userguide/html/000_Index.html), [PIT Maven quickstart](https://pitest.org/quickstart/maven/), [Spring transaction proxies and self-invocation](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html).

## Useful phrases for interviews

- "We do risk-based review: money and migrations get line-by-line reads."
- "Before the agent refactors, we merge characterization tests."
- "Mutation testing showed half the AI-written tests caught nothing."
- "The `@Transactional` was lost through self-invocation."
- "Renaming a column takes expand and contract across three deploys."
- "Dependency review caught a hallucinated package name."
- "The PR can't merge until every quality gate is green."
