---
title: "What propagation types does @Transactional have? How does REQUIRES_NEW differ from NESTED?"
level: mid
access: pro
order: 430
subtopic: spring-transactional
tags: [spring, transactional, propagation]
posts: [orm-va-jpa-phan-2]
related: [transactional-self-invocation-rollback-rules, long-transaction-harm-idle-in-transaction]
quiz:
  question: "A `@Transactional` method calls `auditService.log()` (another bean, `REQUIRES_NEW`), then throws and rolls back. What happens to the audit record?"
  options:
    - "It is rolled back too, since they share one transaction"
    - "It is rolled back to a savepoint while the outer part commits"
    - "It stays, because `REQUIRES_NEW` already committed on another connection"
    - "It stays only if the outer method catches the exception"
  answer: 2
  why: "`REQUIRES_NEW` suspends the outer transaction, opens a new one on another connection and commits when the method returns, so the outer rollback does not touch it. Savepoints are `NESTED`, and a `NESTED` inner part is lost if the outer rolls back."
---

## Short answer

**Propagation** decides what a method does when a transaction already exists: **`REQUIRED`** (default) joins or creates one, **`REQUIRES_NEW`** opens an independent transaction **on another connection**, **`NESTED`** sets a **savepoint** inside the same transaction. There are also `SUPPORTS`, `NOT_SUPPORTED`, `MANDATORY`, `NEVER`.

```mermaid
flowchart TD
  O["Outer transaction<br/>connection 1"] -->|"REQUIRED"| J["Joins it"]
  O -->|"REQUIRES_NEW"| N["Suspends outer, new tx<br/>connection 2"]
  O -->|"NESTED"| S["Savepoint<br/>same connection"]
  N --> C["Commits independently<br/>even if outer rolls back"]
  S --> R["Really commits only<br/>when outer commits"]
```

**3 points to say:**

1. **`REQUIRES_NEW`** commits independently, good for an **audit log**; **`NESTED`** rolls back alone to its savepoint but loses its work if the outer rolls back.
2. An inner `REQUIRED` method throwing a RuntimeException marks **the whole transaction rollback-only**; if the outer swallows it, commit throws **`UnexpectedRollbackException`**.
3. REQUIRES_NEW under load: each request holds **two connections**, and when the pool runs dry **everything hangs** (pool deadlock); avoid it on hot paths.

## 1. How does REQUIRES_NEW differ from NESTED?

| Criterion | REQUIRES_NEW | NESTED |
|---|---|---|
| Connection | A new (second) one | Shared |
| Inner fails | Only the inner part rolls back | Rolls back to the savepoint |
| Outer fails later | Inner work survives | Inner work is lost too |
| Support | Every transaction manager | JDBC/`DataSourceTransactionManager`; limited with JPA |

Use REQUIRES_NEW for an **audit log** or error state that must survive a rollback of the main work.

## 2. Where does `UnexpectedRollbackException` come from?

1. The inner method (`REQUIRED`) throws a RuntimeException: Spring marks **the whole transaction rollback-only**.
2. The outer method catches it and carries on.
3. At commit, Spring sees the rollback-only flag: it rolls back and throws `UnexpectedRollbackException`.

**Fix**: don't swallow the exception, or use `REQUIRES_NEW`/`NESTED` for the part allowed to fail on its own.

## 3. Why is REQUIRES_NEW dangerous under load?

Each request holds **two connections** at once. With a pool of 10 and 10 concurrent requests all holding their outer connection and waiting for a second: **the pool is drained and everything hangs** until `connectionTimeout` (pool deadlock).

Also, the inner transaction may wait for a row lock held by the suspended outer one: a deadlock **the DB can't detect**, because it spans two connections.

Mitigation: avoid REQUIRES_NEW on hot paths, run it after commit, or use a separate pool.

## Follow-up questions

- **When is `MANDATORY` used?** For methods that must be called inside an existing transaction, such as internal repositories.
- **How do you size the pool?** By the maximum number of connections a request holds at once, not just the request count.
- **What is `NOT_SUPPORTED` for?** Suspend the transaction and run without one, for example a slow call that doesn't need the DB.
- **Trap:** "NESTED is an independent child transaction." It's just a savepoint.
