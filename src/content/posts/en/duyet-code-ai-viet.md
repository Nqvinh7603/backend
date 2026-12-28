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

An agent opened a 1,400-line PR titled "refactor the refund service, no behaviour change". The description was clear and 212 tests were green. The reviewer skimmed it, saw nicer method names than before, and approved after 9 minutes. The next week accounting sent a list of 37 orders: money refunded, status still "paid".

It turned out that `@Transactional` had moved from the outer method to one that is called internally, where it has no effect. The annotation was still there in the diff, just in another place. That is very hard to spot when you read 1,400 lines in nine minutes.

Reading faster won't solve this. The reviewer needs fewer lines to read closely.

## Checking code conventions automatically with ArchUnit

AI makes some mistakes over and over, and automated tools are better than people at catching them. A call to a method that doesn't exist fails to compile. A new library whose name merely resembles a real one shows up in a dependency scan. Your team's own conventions, which get broken most often, can be written as ArchUnit tests:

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

The second rule stops the kind of bug in the story above, where `@Transactional` lands on a non-public method. It doesn't catch public methods calling each other within a class, so the reviewer still has to check for those. Writing conventions as tests has another benefit: the agent can read the build failure and fix it before you ever open the PR.

## Checking AI-written tests with mutation and characterization tests

The 212 green tests in that PR were written by AI too, from the code it had just written. They often mock something and then check the very thing they mocked, so if the code misunderstands the requirement, the tests misunderstand it in the same way.

To find out whether tests catch bugs, break the code on purpose and see if they fail. Mutation testing does this automatically: change `>` to `>=`, drop a call, run the tests again. If the code is wrong and the tests are still green, nothing is checking that spot. In Java you can use PIT, and only on the packages that changed, since the whole project takes a long time.

For a PR that says "no behaviour change", ask for another PR to come first, containing only tests that record what the code does today. These are called characterization tests. Merge that, then refactor. When the old tests still pass on the new code, the claim has something behind it.

## Classifying risk to decide which code to read line by line

```mermaid
flowchart LR
  P["AI-written PR"] --> G["Machine gate: compile, test, ArchUnit, scans"]
  G --> R["Classify risk"]
  R -- "low" --> L["Skim"]
  R -- "high: money, access, migrations" --> H["A human reads every line"]
```

The high-risk group is money, access rights, personal data, migrations, concurrent code and public APIs. When a PR touches these, read all of it, slowly, and read the code around the diff as well, because a diff doesn't show a line that is missing. A method that loads an order by id without checking its owner looks perfectly normal.

For the rest, such as documentation or IDE renames, a skim is fine. If a PR mixes renames with logic changes, send it back and ask for two. An agent splits a PR in minutes, so don't feel bad about asking.

You can also have another AI do the first read, as long as you ask the right thing. Ask "is this code OK?" and you mostly get praise. I ask this:

```text
Here is the diff of a PR described as "refactor, no behaviour change".
1. List every change that could alter behaviour: transactions, validation order, error handling, defaults, queries.
2. For each item, write a test that would fail if behaviour changed.
Do not change code. Do not conclude "safe" without a test for step 2.
```

Its list tells you where to read closely. You are still the one who presses approve, and when something breaks, you are the one people will ask.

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
