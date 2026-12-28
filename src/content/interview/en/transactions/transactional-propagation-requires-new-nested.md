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

Propagation decides what a method does when a transaction already exists: `REQUIRED` joins it, `REQUIRES_NEW` opens an independent one on another connection, `NESTED` sets a savepoint.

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

## 1. `REQUIRES_NEW` keeps the audit log, `NESTED` doesn't

`placeOrder` saves an order, calls `auditService.log()`, then throws because stock ran out. If `log()` is `REQUIRES_NEW`, Spring suspends the order's transaction, opens another and commits it as soon as `log()` returns. The order rolls back and the audit row stays.

If `log()` is `NESTED`, it runs after a savepoint on the same connection. A failure in `log()` only goes back to the savepoint, but when the whole order rolls back the audit row goes with it. `JpaTransactionManager` doesn't allow `NESTED` by default; it is mainly for JDBC.

## 2. The other four propagation types

| Type | Transaction exists | None yet |
|---|---|---|
| `SUPPORTS` | joins | runs without one |
| `MANDATORY` | joins | throws |
| `NOT_SUPPORTED` | suspends it | runs without one |
| `NEVER` | throws | runs without one |

## 3. Swallowing the inner exception causes `UnexpectedRollbackException`

The inner method runs as `REQUIRED` and throws a `RuntimeException`, so Spring marks the whole transaction rollback-only. The outer method catches the exception, carries on, and gets `UnexpectedRollbackException` at commit. Let the exception out, or run the part that is allowed to fail as `REQUIRES_NEW`.

## 4. `REQUIRES_NEW` needs two connections per request

Take a pool of 10 connections and 10 requests that each hold an outer connection and ask for a second. Nobody gives one back, so all of them wait until HikariCP times out, 30 seconds by default. Keep it off APIs with heavy traffic.

## Follow-up questions

- **When is `MANDATORY` used?** When a method is only correct if the caller has opened a transaction, such as the debit step of a transfer.
- **Does `NOT_SUPPORTED` suit slow work?** No; the outer transaction's connection and locks stay held.
- **Trap:** Treat `NESTED` as an independent child transaction and you lose data you thought was saved, because it only commits together with the outer one.
