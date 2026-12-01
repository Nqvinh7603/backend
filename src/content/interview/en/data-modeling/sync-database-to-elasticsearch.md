---
title: "How do you correctly sync data from PostgreSQL/MySQL to Elasticsearch?"
level: senior
access: pro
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
---

## Short answer

**No dual writes** from the app: use an **outbox** or **CDC**, write to ES **idempotently** with `_id` = primary key and an **external version**, plus **reconciliation** and a **full reindex** path. ES is only a **search copy**.

```mermaid
flowchart TD
  D["PostgreSQL / MySQL"] -->|"outbox or CDC"| K["Kafka, key = id"]
  K --> W["Consumer writes ES<br/>external version"]
  W --> E["Elasticsearch"]
  J["Reconciliation job"] -.-> E
```

**3 points to say:**

1. **No dual write**: use an **outbox** in the same transaction or **CDC** (Debezium reading WAL/binlog).
2. **Kafka key = id** keeps ordering; ES writes with **`version_type=external`**, idempotent.
3. **Periodic reconciliation** + full reindex from the DB; **ES filters, the DB decides**.

## 1. Why do dual writes break?

- **The DB commits, ES fails** (timeout, network): permanently out of sync, unnoticed.
- **ES succeeds, the DB rolls back**: search finds a record that doesn't exist.
- **Two concurrent requests** reach ES out of order: an old version overwrites a new one.

## 2. What does the right architecture look like?

```text
App ── tx ──▶ DB (business tables + outbox)
               │ WAL/binlog
           Debezium ──▶ Kafka (key = entity id) ──▶ Indexer ──▶ ES
```

- **Kafka key = entity id**: events for one record stay ordered in one partition.
- **Versioned writes**: `PUT /products/_doc/{id}?version={row_version}&version_type=external`. A late old event is rejected (409); retries are safe.
- **Deletes**: CDC emits a tombstone, the indexer deletes the document.
- **Bulk API** in batches to cut overhead.

## 3. What does reconciliation do?

- Compare **counts/checksums** per id range or `updated_at`, fix drift.
- **Full reindex** to recover after incidents or mapping changes.

## 4. Should constantly changing data go into ES?

A room's per-day availability changes with every booking: putting it in ES means **constant reindexing that still lags by seconds**. Index coarse data to **narrow candidates**, and do the final check in the DB.

## Follow-up questions

- **What sync delay is acceptable?** State an SLO (e.g. p99 < 5 s) and track consumer lag.
- **Documents combining several tables (product + price + stock)?** A change in a child table must trigger a reindex of the parent document. JDBC polling on `updated_at` is simple but misses deletes and same-timestamp updates.
- **Trap:** "`@Transactional` around the DB write and the ES write makes them atomic." ES doesn't take part in the DB transaction.
