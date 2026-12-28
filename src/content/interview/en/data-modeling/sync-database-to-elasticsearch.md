---
title: "How do you correctly sync data from PostgreSQL/MySQL to Elasticsearch?"
level: senior
access: max
order: 930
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

Don't save to the DB and then call Elasticsearch in the same method. Take changes from the DB through an outbox or CDC, write them to ES by primary key with a version, and reconcile regularly.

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

## 1. Why dual writes put data out of sync

```java
orderRepo.save(order);     // PostgreSQL
esClient.index(order);     // HTTP to Elasticsearch
```

If the DB has committed and the second call times out, the order is in the DB, search can't find it, and nobody is told. Wrapping both in `@Transactional` brings the opposite bug: ES takes the order, the DB rolls back, and users find an order that doesn't exist. A DB transaction can't take back an HTTP call.

## 2. Syncing through an outbox or CDC

The service writes the `orders` table and an `outbox` table in the same transaction, so every order has its event. A process reads `outbox` and sends it to Kafka. If you don't want the extra table, use CDC: Debezium reads the DB's log directly.

The message key is the record id, which keeps the changes to one order in sequence. The consumer writes to ES with the row's version:

```http
PUT /orders/_doc/1001?version=7&version_type=external
```

If ES already holds version 7 or later, it answers 409. The consumer treats that as done, so resending is safe however many times it happens.

## 3. Regular reconciliation and full reindex

A bug in the consumer can still leave the two sides different. Run a nightly job that compares counts or checksums by id range and repairs what differs. Also keep a full reindex from the DB ready, for after an incident or when the mapping changes.

## Follow-up questions

- **How much lag is acceptable?** Set your own target, say p99 under 5 seconds, and monitor consumer lag.
- **Is polling by `updated_at` OK?** It's easy to build, but it misses deletes and updates that share a timestamp.
- **Trap:** Swapping the order and writing ES before the DB. The bug is still there, only reversed: ES has an order the DB doesn't.
