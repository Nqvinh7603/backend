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

Usually `@Transactional` moved onto **a method called internally via `this`**: an internal call **bypasses the proxy**, so it runs **with no transaction** and a failure midway leaves half-written data.

```mermaid
flowchart TD
  C["Controller"] --> P["Spring proxy"]
  P --> A["refund: annotation removed"]
  A -->|"this.applyRefund"| B["applyRefund: @Transactional"]
  B --> X["Proxy skipped,<br/>no transaction"]
```

**3 points to say:**

1. Self-invocation loses `@Transactional`.
2. Write a test forcing a midway failure before refactoring.
3. ArchUnit keeps the rule for humans and AI alike.

## 1. What does the refactored code look like?

Like registered mail only counts if it goes through the post office (the proxy): handing it over yourself has no guarantee.

```java
public void importOrders(List<Order> orders) {
    validate(orders);
    this.saveAll(orders);   // via this: skips the proxy, no transaction
}
@Transactional public void saveAll(List<Order> orders) { ... }
```

Details in [@Transactional pitfalls](https://steelreed.com/en/interview/transactions/transactional-self-invocation-rollback-rules/).

## 2. How do you prove it with a test?

- Make the repository throw on the 3rd record.
- Check the database has no records from that import (rollback).
- Write this test **before** letting AI refactor.

## 3. The ArchUnit rule

`@Transactional` only on `public` service-layer methods, and transactional methods never called via `this`.

## Follow-up questions

- **Other "harmless-looking" changes to watch?** Reordered calls, swallowed exceptions, `@Async` changes, new return types.
- **Does Spring warn you?** No, the code runs normally, just without a transaction.
- **Trap:** "Green tests after a refactor mean behaviour is unchanged." Tests that don't force a midway failure won't notice the lost rollback.
