---
title: "What propagation types does @Transactional have? How does REQUIRES_NEW differ from NESTED?"
level: senior
access: pro
order: 420
subtopic: spring-transactional
tags: [spring, transactional, propagation]
posts: [orm-va-jpa-phan-2]
related: [transactional-self-invocation-rollback-rules, long-transaction-harm-idle-in-transaction]
---

## Short answer

**Propagation** decides what a method does when a transaction already exists: **`REQUIRED`** (default: join or create), **`REQUIRES_NEW`** (suspend the outer one and open an independent transaction **on another connection**), **`NESTED`** (a **savepoint** inside the same transaction), plus `SUPPORTS`, `NOT_SUPPORTED`, `MANDATORY`, `NEVER`. REQUIRES_NEW **commits independently** even if the outer one rolls back later; NESTED can roll back just the inner part to the savepoint, but only truly commits when the outer one does.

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

## Summary

- REQUIRED: join or create (default).
- REQUIRES_NEW: an independent transaction on a second connection.
- NESTED: a savepoint in the same transaction.
- Swallowing an exception under REQUIRED causes `UnexpectedRollbackException`.

## Follow-up questions

- **When is `MANDATORY` used?** For methods that must be called inside an existing transaction, such as internal repositories.
- **How do you size the pool?** By the maximum number of connections a request holds at once, not just the request count.
- **What is `NOT_SUPPORTED` for?** Suspend the transaction and run without one, for example a slow call that doesn't need the DB.
- **Trap:** "NESTED is an independent child transaction." It's just a savepoint.
