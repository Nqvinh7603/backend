---
title: "How do you correctly sync data from PostgreSQL/MySQL to Elasticsearch?"
level: senior
access: pro
order: 830
subtopic: elasticsearch
tags: [elasticsearch, cdc, outbox, consistency]
posts: [elasticsearch-indexing-co-ban]
related: [elasticsearch-reindex-analyzer-shard-count, elasticsearch-bool-filter-nested-refresh, homestay-booking-prevent-double-booking]
---

## Short answer

**No dual writes** from the application. Use an **outbox** in the same transaction or **CDC** (Debezium reading WAL/binlog into Kafka), write to ES **idempotently** with `_id` = primary key and `version_type=external` using the row version, plus a **reconciliation job** and a **full reindex** path from the DB. ES is only **a copy for searching**; decisions that must be exact are still checked in the DB.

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

## Summary

- No dual writes; use an outbox or CDC.
- Kafka key = id to keep order.
- ES writes with external versions, idempotent.
- Periodic reconciliation + the ability to fully reindex.
- ES filters; the DB decides.

## Follow-up questions

- **What sync delay is acceptable?** State an SLO (e.g. p99 < 5 s) and track consumer lag.
- **Documents combining several tables (product + price + stock)?** A change in a child table must trigger a reindex of the parent document. JDBC polling on `updated_at` is simple but misses deletes and same-timestamp updates.
- **Trap:** "`@Transactional` around the DB write and the ES write makes them atomic." ES doesn't take part in the DB transaction.
