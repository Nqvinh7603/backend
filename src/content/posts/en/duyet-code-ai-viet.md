---
title: "Reviewing AI-written code: a risk-based checklist and automated checks"
description: "An agent writes a 1,400-line PR, 212 tests are green, it is approved in 9 minutes, and a week later 37 refunds are wrong. Which parts of AI code to leave to machines, which to read yourself, and how to tell whether the tests catch anything."
date: 2026-11-27
area: devops-tooling
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [code-review, ai-generated-code, archunit, mutation-testing, static-analysis, pull-request]
coverIcon: "lucide:scan-eye"
---

> **Backend in the AI era** series: [1. Calling an LLM from the backend](/en/posts/goi-llm-tu-backend) · [2. LLM API cost and latency](/en/posts/chi-phi-va-do-tre-llm-api) · [3. Prompt injection and LLM application security](/en/posts/prompt-injection-va-bao-mat-ung-dung-llm) · **4. Reviewing AI-written code** · [5. RAG with pgvector](/en/posts/rag-postgresql-pgvector) · [6. Hybrid search](/en/posts/tim-kiem-lai-full-text-vector-rerank) · [7. Observability for LLM calls](/en/posts/observability-cho-llm-call) · [8. Evaluating LLM output](/en/posts/danh-gia-output-llm) · [9. Tool calling and agents](/en/posts/goi-tool-va-agent-trong-backend) · [10. An AI-agent-friendly codebase](/en/posts/codebase-than-thien-voi-ai-agent)

:::summary
AI code rarely has syntax errors. It goes wrong in things the diff doesn't show: a lost transaction, a missing permission check, a migration that kills the running version. Let machines stop the mistakes that keep coming back, and save your energy for reading line by line where money, access and data are involved. A PR that claims "no behaviour change" needs tests that prove it, written before the change.
:::

::::sheet
### Why AI-written code is hard to review
- The code and the PR description look plausible
- Tests by the same AI can repeat the code's misunderstanding
- A diff doesn't show a missing permission check or a lost transaction

### Automated checks in CI
- Compile, tests, linters, ArchUnit
- Mutation testing with PIT on changed packages
- Dependency and secret scans, migration lint

### Code a reviewer reads line by line
- Money, access rights, personal data
- Migrations, concurrent code, public APIs
- Error handling and rollback

### Interview points
- How do you review a 1,400-line AI PR? → Run automated checks, split it, read the high-risk parts closely.
- Are green tests enough? → No, mutation testing shows whether they catch bugs.
::::

An agent opened a 1,400-line PR titled "refactor the refund service, no behaviour change". 212 tests were green and the reviewer approved after 9 minutes. The next week accounting sent a list of 37 orders: money refunded, status still "paid".

It turned out that `@Transactional` had moved from the outer method to one that is called internally, where it has no effect. To catch a bug like that, the reviewer needs fewer lines to read closely.

## Checking code conventions automatically with ArchUnit

**Your team's own conventions are what AI breaks most often. Write them as ArchUnit tests so a violation fails the build.**

```java
@AnalyzeClasses(packages = "com.shop")
class ArchitectureTest {
    @ArchTest
    static final ArchRule web_does_not_use_repositories =
        noClasses().that().resideInAPackage("..web..")
            .should().dependOnClassesThat().resideInAPackage("..repository..");

    @ArchTest // blocks the most common self-invocation shape
    static final ArchRule transactional_only_on_public_service_methods =
        methods().that().areAnnotatedWith(Transactional.class)
            .should().bePublic()
            .andShould().beDeclaredInClassesThat().resideInAPackage("..service..");
}
// mvn verify -> a violation fails the build, naming the class and method
```

| Mistake AI repeats | What catches it |
| --- | --- |
| Calling a method that doesn't exist | The compiler |
| Adding a library whose name resembles a real one | The dependency scan |
| `@Transactional` on a non-public method | The second rule above |
| Public methods calling each other within a class | None of these tools, so the reviewer has to check |

The agent can also read the build failure and fix it before you ever open the PR.

## Checking AI-written tests with mutation and characterization tests

**AI writes tests from the code it has just written, so if the code misunderstands the requirement, the tests do too. Green tests prove nothing yet.**

- Mutation testing breaks the code on purpose, such as changing `>` to `>=` or dropping a call, and runs the tests again. If they stay green, nothing is checking that spot. Java has PIT; run it only on the packages that changed, since the whole project takes a long time.
- Characterization tests record what the code does today. For a "no behaviour change" PR, ask for a PR with only these tests and merge it first. If they still pass after the refactor, the claim has something behind it.

## Classifying risk to decide which code to read line by line

**Read every line that touches money, access or data, including the code around the diff, because a diff doesn't show a line that is missing.**

```mermaid
flowchart LR
  P["AI-written PR"] --> G["Machine gate: compile, test, ArchUnit, scans"]
  G --> R["Classify risk"]
  R -- "low" --> L["Skim"]
  R -- "high: money, access, migrations" --> H["A human reads every line"]
```

| The PR touches | How to review it |
| --- | --- |
| Money, access rights, personal data, migrations, concurrent code, public APIs | Read all of it, slowly |
| Documentation, IDE renames | Skim |
| Renames mixed with logic changes | Send it back; an agent splits it in minutes |

You can have another AI do the first read. Ask "is this code OK?" and you mostly get praise, so I ask this:

```text
Here is the diff of a PR described as "refactor, no behaviour change".
1. List every change that could alter behaviour: transactions, validation order, error handling, defaults, queries.
2. For each item, write a test that would fail if behaviour changed.
Do not change code. Do not conclude "safe" without a test for step 2.
```

Its list tells you where to read closely. You are still the one who approves and answers for it.

## Exercises

### Exercise 1: Find the `@Transactional` bug after AI splits a method

The old version had `@Transactional` on `public void refund(long orderId)`. AI split it as below, described as "split for readability only". Find the bug, think of a test that proves it, then fix it.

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

::::deep[Solution for Exercise 1]
`refund` calls `applyRefund` on the object itself, not through Spring's proxy, so `@Transactional` has no effect. The money goes back at `reverse`, and if `save` then fails the order still says "paid".

The test: call `refund` in an integration test and check `TransactionSynchronizationManager.isActualTransactionActive()` inside `applyRefund`. Or make `orders.save` throw, then check that every earlier change in the database was rolled back.

The fix: put `@Transactional` back on `refund`. The ArchUnit rule above goes red straight away too, because `applyRefund` isn't public.

The old version already had one more problem: calling the payment gateway while a transaction is open holds a database connection during a network wait, and a rollback can't take back money that was refunded. Refunds also need an idempotency key so that a repeated call doesn't pay out twice.
::::

### Exercise 2: Handle a `RENAME COLUMN` failure in a rolling deploy

A rolling deploy has just started. For the first four minutes, 50% of requests fail with a 500 and `column "phone" does not exist`, only on pods running the old version. The PR contains `ALTER TABLE customer RENAME COLUMN phone TO phone_number;`. Explain it, say what to do now, and how it should have been done.

::::deep[Solution for Exercise 2]
The first new pod runs the migration when it starts, and the column is renamed at once. The old pods are still serving customers and still look for `phone`.

Rolling back the app doesn't help now, because the column already has its new name. Letting the deploy finish is quickest. If you must return to the old version, run another migration that brings `phone` back.

The right way is to spread it over several deploys, known as expand and contract: add the new column, write to both, copy the old data, switch the reads, and only then drop the old column. Add a lint step that blocks `RENAME COLUMN` and `DROP COLUMN` until someone has approved them separately.
::::

## Useful phrases for interviews

- "We do risk-based review: money and migrations get line-by-line reads."
- "Before the agent refactors, we merge characterization tests."
- "Mutation testing showed half the AI-written tests caught nothing."
- "The `@Transactional` was lost through self-invocation."
- "Renaming a column takes expand and contract across three deploys."
- "Dependency review caught a hallucinated package name."
- "The PR can't merge until every quality gate is green."
