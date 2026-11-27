---
title: "An AI \"no behaviour change\" method extraction leaves data half-written: where's the bug and how do you prevent it?"
level: mid
access: pro
order: 120
tags: [spring, transactional, code-review, ai-generated-code, archunit]
posts: [duyet-code-ai-viet, orm-va-jpa-phan-2]
related: [transactional-self-invocation-rollback-rules, reviewing-ai-generated-pr]
---

## Short answer

Usually `@Transactional` moved from a public method to a method called internally through `this`. Spring applies transactions through a proxy, so an internal call bypasses it (self-invocation) and the whole chain runs without a transaction: a failure mid-way leaves data half-written. Prevent it with characterization tests written before the refactor (force a failure mid-way, check the rollback) and an ArchUnit rule that keeps `@Transactional` on public service-layer methods only.

## Deep dive

```java
public void refund(long orderId) {          // before the refactor: @Transactional was here
    Order order = orders.findById(orderId).orElseThrow();
    validate(order);
    applyRefund(order);                      // called through this: no proxy
}

@Transactional                               // has no effect when called as above
void applyRefund(Order order) { ... }
```

- A test that proves it: an integration test where the `save` step throws after the payment gateway was called, asserting the earlier changes rolled back; or assert `TransactionSynchronizationManager.isActualTransactionActive()`.
- The ArchUnit rule:

```java
@ArchTest
static final ArchRule transactional_only_on_public_service_methods =
        methods().that().areAnnotatedWith(Transactional.class)
                .should().bePublic()
                .andShould().beDeclaredInClassesThat().resideInAPackage("..service..");
```

- Other "harmless-looking" changes to look for in AI refactors: a different validation order, swallowed exceptions, changed defaults, two queries merged into one.

## Tips & follow-ups

- Follow-up: "Is calling the payment gateway inside a transaction OK?" → it holds a DB connection while waiting on the network and can't roll back money; split it out, use an outbox or an idempotency key.
- Bonus points: the ArchUnit rule doesn't prove every self-invocation bug away but blocks the common form, and lets the agent read the failure and fix it.
