---
title: "How do you correctly sync data from PostgreSQL/MySQL to Elasticsearch?"
level: senior
access: pro
order: 1290
tags: [elasticsearch, cdc, outbox, consistency]
posts: [elasticsearch-indexing-co-ban]
related: [elasticsearch-reindex-analyzer-shard-count, elasticsearch-bool-filter-nested-refresh, homestay-booking-prevent-double-booking]
---

## Short answer

Do not dual-write from the application. Use an outbox in the same transaction or CDC (Debezium reading WAL/binlog into Kafka), index into ES idempotently with `_id` = primary key and `version_type=external` using the row version, plus a periodic reconciliation job and a full reindex path from the DB. ES is only a search copy; decisions that must be exact (in stock, room available) are still checked in the DB.

## Deep dive

### Why dual writes break

- DB commits, ES fails (timeout, network) → permanently out of sync, unnoticed.
- ES succeeds, DB rolls back → search finds a record that does not exist.
- Two concurrent requests may reach ES out of order → the old version overwrites the new one.

### The right architecture

```text
App ── tx ──▶ DB (business tables + outbox)
               │ WAL/binlog
           Debezium ──▶ Kafka (key = entity id) ──▶ Indexer ──▶ ES
```

- Kafka key = entity id so events for the same record stay ordered within one partition.
- The indexer re-reads the full record from the DB or uses the event payload, and writes `PUT /products/_doc/{id}?version={row_version}&version_type=external`: late stale events are rejected (409), and retries are safe.
- Deletes: CDC emits a tombstone → the indexer deletes the document.
- Use the Bulk API in batches to cut overhead.

### Reconciliation

A job compares counts/checksums by id range or `updated_at` and fixes drift; a full reindex path recovers from incidents or mapping changes.

### Rapidly changing data

Per-day room availability changes with every booking; putting it in ES means constant reindexing and still seconds of lag. Index coarse information to narrow candidates, and do the final check in the DB.

## Tips & follow-ups

- Follow-up: "How much sync lag is acceptable?" — state an SLO (e.g. p99 < 5 s) and track consumer lag.
- Documents denormalized from several tables (product + price + stock): changes in child tables must trigger reindexing of the parent document.
- Senior point: Logstash/JDBC polling by `updated_at` is simple but misses deletes and updates sharing a timestamp.
- **Common misconception:** wrapping both the DB write and the ES write in `@Transactional` makes them atomic — ES does not take part in the DB transaction.
