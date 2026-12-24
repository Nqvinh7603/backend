---
title: "What propagation types does @Transactional have? How does REQUIRES_NEW differ from NESTED?"
level: mid
access: pro
order: 450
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
  wrong:
    - "Sharing one transaction is the default `REQUIRED`. `REQUIRES_NEW` suspends the outer one and runs its own."
    - "Savepoints are how `NESTED` works. And here the outer part rolls back; it does not commit."
    - "The audit was committed as soon as `log()` returned. Whether the outer method catches the exception changes nothing."
---

## Short answer

**Propagation** decides what a method does when a transaction already exists: **`REQUIRED`** joins it, **`REQUIRES_NEW`** opens an **independent one on another connection**, **`NESTED`** sets a **savepoint** (a point to roll back to).

```mermaid
flowchart TD
  O["Outer transaction<br/>connection 1"] -->|"REQUIRED"| J["Joins it"]
  O -->|"REQUIRES_NEW"| N["Suspends outer, new tx<br/>connection 2"]
  O -->|"NESTED"| S["Savepoint<br/>same connection"]
  N --> C["Commits independently<br/>even if outer rolls back"]
  S --> R["Really commits only<br/>when outer commits"]
```


**3 points to say:**

1. REQUIRES_NEW commits on its own; good for audit logs.
2. NESTED is just a savepoint; if the outer fails, all is lost.
3. REQUIRES_NEW holds two connections and can drain the pool.

## 1. How do REQUIRES_NEW and NESTED differ?

Like drafting: REQUIRES_NEW writes on **a separate sheet** (kept even if the main one is torn up), NESTED puts **a bookmark** on the same sheet.

| | REQUIRES_NEW | NESTED |
|---|---|---|
| Connection | New | Shared |
| Outer fails later | Inner part stays | Inner part lost too |
| Support | Everywhere | Mainly JDBC |

## 2. Where does `UnexpectedRollbackException` come from?

1. The inner method (`REQUIRED`) throws a RuntimeException: **the whole transaction** is marked rollback-only.
2. The outer method catches it and carries on.
3. At commit, Spring rolls back and throws `UnexpectedRollbackException`.

Fix: don't swallow the exception, or use `REQUIRES_NEW`/`NESTED` for the part allowed to fail alone.

## 3. Why is REQUIRES_NEW dangerous?

Each request holds **two connections** at once. Pool of 10, 10 requests each holding an outer connection and waiting for a second: **everything hangs**. Avoid it on hot paths.

## Follow-up questions

- **When is `MANDATORY` used?** When a method must be called inside an existing transaction.
- **What is `NOT_SUPPORTED` for?** Suspending the outer transaction so the method runs without one; the outer connection and locks stay held, so it doesn't suit slow work.
- **Trap:** "NESTED is an independent child transaction." It's only a savepoint.
