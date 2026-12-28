---
title: "An AI \"no behaviour change\" method extraction leaves data half-written: where's the bug and how do you prevent it?"
level: mid
access: pro
order: 730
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
  wrong:
    - "The annotation only takes effect when the call goes through Spring's proxy; a call via `this` skips it."
    - "Spring does not detect self-invocation: the app starts normally and runs without a transaction."
    - "No transaction is opened at all, so there is nothing to roll back; the rows already written stay."
---

## Short answer

Usually `@Transactional` has moved onto a method called through `this`. That call skips Spring's proxy, so there is no transaction and a failure midway leaves partial data.

```mermaid
flowchart TD
  C["Controller"] --> P["Spring proxy"]
  P --> A["refund: annotation removed"]
  A -->|"this.applyRefund"| B["applyRefund: @Transactional"]
  B --> X["Proxy skipped,<br/>no transaction"]
```

**3 points to say:**

1. Calling through `this` loses `@Transactional`.
2. Write a test that fails midway before refactoring.
3. ArchUnit holds the rule for people and AI alike.

## 1. How calling through `this` loses the transaction

Before the refactor, a failure on the third of five imported orders rolled back the whole batch. After the AI extracted a method, the same failure leaves the first two orders in the database. The new code looks like this:

```java
public void importOrders(List<Order> orders) {
    validate(orders);
    this.saveAll(orders);   // via this: skips the proxy, no transaction
}
@Transactional public void saveAll(List<Order> orders) { ... }
```

Spring opens the transaction in a proxy wrapped around the bean. `this` points straight at the object inside, so the annotation on `saveAll` does nothing. The loop saves orders one by one and each save commits by itself, which is why two of them stay behind.

Put `@Transactional` on `importOrders`, or move `saveAll` to another bean. Similar cases are in [@Transactional pitfalls](https://steelreed.com/en/interview/transactions/transactional-self-invocation-rollback-rules/).

## 2. Write a rollback test before refactoring

Make the repository throw on the third order, call `importOrders`, then count that import's orders in the database. The count must be 0. Leave `@Transactional` off the test itself, or the test's own transaction will wrap the part you are checking.

Get it green on the old code, then let the AI extract the method. A bad extraction turns it red at once.

## 3. Ban self-invocation with ArchUnit `ProxyRules`

ArchUnit's `ProxyRules` has a rule against calling a method of the same class that carries a given annotation; pass it `Transactional.class`. Add a second rule that keeps `@Transactional` on `public` service-layer methods.

## Follow-up questions

- **Which other harmless-looking changes need a close look?** Reordered calls, swallowed exceptions, `@Async` added or removed, a new return type.
- **Does Spring warn you?** No, the app starts and runs normally.
- **Trap:** Seeing the old tests still green and trusting that nothing changed. If they only cover the success path, losing the rollback turns none of them red.
