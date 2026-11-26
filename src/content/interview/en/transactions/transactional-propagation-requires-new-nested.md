---
title: "What propagation types does @Transactional have? How does REQUIRES_NEW differ from NESTED?"
level: senior
access: pro
order: 150
tags: [spring, transactional, propagation]
posts: [orm-va-jpa-phan-2]
related: [transactional-self-invocation-rollback-rules, long-transaction-harm-idle-in-transaction]
---

## Short answer

Propagation decides what a method does when a transaction already exists: `REQUIRED` (default, join or create), `REQUIRES_NEW` (suspend the outer transaction and open an independent one on another connection), `NESTED` (a savepoint inside the same transaction), `SUPPORTS`, `NOT_SUPPORTED`, `MANDATORY`, `NEVER`. REQUIRES_NEW commits independently, even if the outer transaction later rolls back; NESTED can roll back just the inner part to the savepoint, but only really commits when the outer transaction commits.

## Deep dive

| | REQUIRES_NEW | NESTED |
|---|---|---|
| Connection | A new (second) one | Shared |
| Inner fails | Only inner rolls back | Rolls back to the savepoint |
| Outer fails later | Inner work survives | Inner work is lost too |
| Support | Every transaction manager | JDBC/`DataSourceTransactionManager`; limited with JPA |

A REQUIRES_NEW use case: audit logs or failure status that must survive even when the main business work rolls back.

`UnexpectedRollbackException`: an inner `REQUIRED` method throws a RuntimeException, and Spring marks the whole transaction rollback-only. The outer method catches it and carries on; at commit, Spring sees the rollback-only flag, rolls back and throws `UnexpectedRollbackException`. Fix: don't swallow the exception, or use `REQUIRES_NEW`/`NESTED` for the part allowed to fail on its own.

REQUIRES_NEW risk under load: each request holds two connections at once. With a pool of 10 and 10 concurrent requests that have all taken their outer connection and wait for a second → the pool is drained and everything hangs until `connectionTimeout` (pool deadlock). The inner transaction may also wait on a row lock held by the suspended outer one — a deadlock the database can't detect because it spans two connections. Mitigate: avoid REQUIRES_NEW on hot paths, run it after commit, or use a separate pool.

## Tips & follow-ups

- Follow-up: when is `MANDATORY` used? For repositories/methods that must be called inside an existing transaction.
- Senior angle: size the pool by the maximum connections per request, not just request count.
- **Common misconception:** NESTED is an independent child transaction. It's just a savepoint.
