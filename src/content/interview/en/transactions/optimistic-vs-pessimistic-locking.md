---
title: "How do optimistic and pessimistic locking differ, and when do you use each?"
level: mid
access: pro
order: 80
tags: [optimistic-locking, pessimistic-locking, concurrency]
posts: [optimistic-va-pessimistic-locking, transaction-isolation-locking, orm-va-jpa-phan-2]
related: [optimistic-locking-version-column, jpa-lock-mode-types-pessimistic-write, lost-update-write-skew-serializable]
---

## Short answer

Pessimistic locking assumes conflicts will happen, so it locks before reading (`SELECT ... FOR UPDATE`) and others wait. Optimistic locking assumes conflicts are rare: no locks, just a check at write time with a `version` column (`UPDATE ... WHERE id = ? AND version = ?`); zero affected rows means a conflict to retry or report. Low contention, short transactions or edits spanning several requests → optimistic; high contention on a few hot rows → pessimistic.

## Deep dive

| | Optimistic | Pessimistic |
|---|---|---|
| Mechanism | Version check on write | Row lock on read |
| Low contention | Nearly free | Locking cost, waiting |
| High contention | Constant retries, wasted work | Orderly queue |
| Across requests (edit form) | Works, version travels with the form | Impossible, can't hold a lock across HTTP |
| Risk | Errors to handle in UI/retry | Deadlocks, held connections |

Example with numbers: editing customer profiles, a few edits per record per day → the chance of two simultaneous edits is near zero, go optimistic. A flash-sale SKU receiving 1,000 requests/second → optimistic could fail 90% of requests and trigger retry storms; use an atomic conditional UPDATE (`SET stock = stock - 1 WHERE stock > 0`), pessimistic locks, or a queue.

Why `synchronized` doesn't fix database race conditions: it only locks within one JVM. Three instances means three independent locks; plus jobs, admin tools and other services write too. The correct boundary for correctness is the database.

## Tips & follow-ups

- Follow-up: where does an atomic conditional UPDATE fit? It uses the UPDATE's own short row lock and is often the best choice for counters.
- Senior angle: talk about contention numbers and retry cost instead of "it depends".
- **Common misconception:** optimistic is always faster because it doesn't lock. Under high contention, retries make it slower.
