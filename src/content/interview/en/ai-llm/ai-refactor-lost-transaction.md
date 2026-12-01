---
title: "An AI \"no behaviour change\" method extraction leaves data half-written: where's the bug and how do you prevent it?"
level: mid
access: pro
order: 720
subtopic: ai-written-code
tags: [spring, transactional, code-review, ai-generated-code, archunit]
posts: [duyet-code-ai-viet, orm-va-jpa-phan-2]
related: [transactional-self-invocation-rollback-rules, reviewing-ai-generated-pr]
quiz:
  question: "AI moved the DB writes into a new `@Transactional` method and calls it via `this.saveAll(...)` in the same class. What happens on a failure midway?"
  options:
    - "It rolls back normally, because the annotation is still on that method"
    - "Spring fails at startup because of the internal call to a `@Transactional` method"
    - "Two nested transactions open, so it rolls back twice"
    - "No transaction: calling via `this` bypasses the proxy, leaving partial writes"
  answer: 3
  why: "`@Transactional` works through a proxy; self-invocation goes straight to the object, so no transaction is opened. Spring raises no error, so you need a test that forces a midway failure and checks the rollback."
---

## Short answer

Usually `@Transactional` was moved onto **a method called internally via `this`**: an internal call **bypasses the proxy**, so the whole chain runs **without a transaction** and a mid-way failure leaves half-written data.

```mermaid
flowchart TD
  C["Controller"] --> P["Spring proxy"]
  P --> A["refund: annotation removed"]
  A -->|"this.applyRefund"| B["applyRefund: @Transactional"]
  B --> X["Proxy skipped,<br/>no transaction"]
```

**3 points to say:**

1. `@Transactional` works through a **proxy**; calling via **`this`** (self-invocation) loses it. Details in [The @Transactional pitfalls](/en/interview/transactions/transactional-self-invocation-rollback-rules/).
2. Catch it with a **spec test written before the refactor**: force a mid-way failure, assert **rollback**.
3. **ArchUnit**: `@Transactional` only on **public service-layer methods**; scrutinize every "harmless" change in an AI refactor.

## 1. What does the refactored code look like?

```java
public void refund(long orderId) {          // before the refactor: @Transactional was here
    Order order = orders.findById(orderId).orElseThrow();
    validate(order);
    applyRefund(order);                      // called via this: no proxy
}

@Transactional                               // has no effect when called like this
void applyRefund(Order order) { ... }
```

## 2. How do you prove it with a test?

- **Integration test**: make the `save` step throw after the payment gateway was called, and assert earlier changes **rolled back**.
- Or assert `TransactionSynchronizationManager.isActualTransactionActive()` inside the method.
- The test must **exist before the refactor**, so it catches the behaviour change.

## 3. The ArchUnit rule

```java
@ArchTest
static final ArchRule transactional_only_on_public_service_methods =
        methods().that().areAnnotatedWith(Transactional.class)
                .should().bePublic()
                .andShould().beDeclaredInClassesThat().resideInAPackage("..service..");
```

It doesn't prove away every self-invocation, but it **blocks the most common form**, and lets the agent **fix it by reading the error**.

## 4. Other "harmless-looking" changes to scrutinise?

- **Reordered validation**.
- **Swallowed exceptions**.
- **Changed default values**.
- **Two queries merged** into one.

## Follow-up questions

- **Is calling the payment gateway inside the transaction OK?** No: it holds a DB connection while waiting on the network and can't roll back money; split it out with an outbox or an idempotency key.
- **Trap:** "A refactor doesn't change behaviour, so no new test is needed." That assumption is exactly how the transaction vanished unnoticed.
