---
title: "An AI \"no behaviour change\" method extraction leaves data half-written: where's the bug and how do you prevent it?"
level: mid
access: pro
order: 720
subtopic: ai-written-code
tags: [spring, transactional, code-review, ai-generated-code, archunit]
posts: [duyet-code-ai-viet, orm-va-jpa-phan-2]
related: [transactional-self-invocation-rollback-rules, reviewing-ai-generated-pr]
---

## Short answer

Usually `@Transactional` got **moved from a public method onto a method called internally via `this`**. An internal call **bypasses the proxy** (self-invocation), so the whole chain runs **without a transaction**: a failure midway leaves half-written data. The proxy mechanism and the fixes are in [The @Transactional pitfalls](/en/interview/transactions/transactional-self-invocation-rollback-rules/). Prevent it with **specification tests written before the refactor** (force a mid-way failure, check rollback) and **an ArchUnit rule** that keeps `@Transactional` on public service-layer methods only.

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

## Summary

- `@Transactional` works through a proxy; calls via `this` lose it.
- Specification tests before the refactor: force failure, check rollback.
- ArchUnit: `@Transactional` only on public service-layer methods.
- Scrutinise "harmless" changes in AI refactors.

## Follow-up questions

- **Is calling the payment gateway inside the transaction OK?** No: it holds a DB connection while waiting on the network and can't roll back money; split it out with an outbox or an idempotency key.
- **Trap:** "A refactor doesn't change behaviour, so no new test is needed." That assumption is exactly how the transaction vanished unnoticed.
