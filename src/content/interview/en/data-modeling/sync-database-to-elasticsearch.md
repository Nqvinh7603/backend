---
title: "How do you correctly sync data from PostgreSQL/MySQL to Elasticsearch?"
level: senior
access: max
order: 830
subtopic: elasticsearch
tags: [elasticsearch, cdc, outbox, consistency]
posts: [elasticsearch-indexing-co-ban]
related: [elasticsearch-reindex-analyzer-shard-count, elasticsearch-bool-filter-nested-refresh, homestay-booking-prevent-double-booking]
quiz:
  question: "A service saves an order to PostgreSQL and then calls Elasticsearch to index it in the same method (dual write). What is the problem?"
  options:
    - "Nothing, if both calls are wrapped in `@Transactional`"
    - "It is just a bit slower; correctness is unaffected"
    - "If one side succeeds and the other fails they diverge for good; use outbox or CDC"
    - "Fine if you swap the order: write ES first, then PostgreSQL"
  answer: 2
  why: "The DB and ES share no transaction, so a crash or network error between the calls leaves them silently out of sync. `@Transactional` cannot cover ES; outbox/CDC takes changes from the DB itself."
  wrong:
    - "`@Transactional` only manages the database connection. The ES call is HTTP, and a DB rollback does not undo it."
    - "The main issue is correctness: a crash or network error between the two calls leaves an order in the DB but not in ES."
    - "Swapping only flips the mismatch: if ES has the order and the PostgreSQL write fails, users find an order that does not exist."
---

## Short answer

**Don't dual-write** from the app (save to the DB, then call ES in the same method): use an **outbox** or **CDC**, write to ES **idempotently** by primary key, plus **reconciliation**. ES is only **a copy for searching**.

```mermaid
flowchart TD
  D["PostgreSQL / MySQL"] -->|"outbox or CDC"| K["Kafka, key = id"]
  K --> W["Consumer writes ES<br/>external version"]
  W --> E["Elasticsearch"]
  J["Reconciliation job"] -.-> E
```

**3 points to say:**

1. No dual writes; take changes from the DB.
2. Write ES with versions, idempotently.
3. Be able to reconcile and reindex.

## 1. Why do dual writes break?

Like a cashier who writes the ledger and then copies it onto a noticeboard by hand: forget once and the board is wrong forever, unnoticed.
- **DB commits, ES fails** (timeout, network): permanently out of sync.
- **ES succeeds, DB rolls back**: search finds a record that doesn't exist.
- `@Transactional` can't cover ES: the two systems share no transaction.

## 2. What does the right architecture look like?

- **Outbox**: write the business table and an `outbox` table in the same transaction; a process reads the outbox and sends it on. Or **CDC** (Debezium reading the DB's log).
- Send through Kafka with **key = record id**, so changes to the same record stay in order.
- Write to ES with a version: `PUT /products/_doc/{id}?version={row_version}&version_type=external`; a stale event arriving late is rejected, so retries are safe.

## 3. What does reconciliation do?

- Periodically compare counts or checksums by id range and fix the gaps.
- Have a ready way to **reindex everything** from the DB to recover after incidents or mapping changes.

## Follow-up questions

- **How much sync lag is acceptable?** Set a target (e.g. p99 under 5 seconds) and monitor consumer lag.
- **Is polling by `updated_at` OK?** Simple, but it misses deletes and updates sharing a timestamp.
- **Trap:** "`@Transactional` around the DB write and ES write makes them atomic." ES doesn't take part in the DB's transaction.
