---
title: "What is CQRS, when is it worth it, and when is it overkill?"
level: mid
access: free
order: 260
subtopic: communication
tags: [cqrs, read-model, eventual-consistency]
posts: [microservices-ranh-gioi-service, replication-primary-replica-va-tach-doc-ghi]
related: [event-driven-architecture-pros-cons, sync-vs-async-service-communication, read-your-writes-replica-routing-spring]
quiz:
  question: "A simple CRUD catalog app reads and writes the same shape of data under low load. What about applying CQRS with event sourcing?"
  options:
    - "Do it, because CQRS always requires event sourcing"
    - "Do it, because splitting reads and writes keeps data instantly consistent"
    - "Overkill: it doubles the complexity and adds eventual consistency for nothing"
    - "Do it, because splitting the model early makes it easier to scale later"
  answer: 2
  why: "CQRS pays off when reads and writes have clearly different needs; for CRUD it only adds syncing, two places to debug and eventual consistency. CQRS does not require event sourcing either, so pick the lowest level that is enough."
---

## Short answer

**CQRS** splits the **write model** (commands; constraints, transactions) from the **read model** (queries; data pre-shaped for screens), kept in sync via **events or CDC**. It pays off when reads and writes have **very different needs**; for plain CRUD it **doubles the complexity**.

```mermaid
flowchart TD
  U["Client"] -->|"command"| W["Write model<br/>constraints, transactions"]
  W -->|"events or CDC"| R["Read model<br/>pre-shaped for screens"]
  U -->|"query"| R
```

**3 points to say:**

1. Separate the **write model** (normalized, ACID) from the **read model** (denormalized, fast); **event sourcing is not required**.
2. There are **four levels**, from separate classes on one DB to event sourcing; **pick the lowest level** that solves the problem.
3. The cost: **eventual consistency**, syncing, debugging in two places; worth it when reads and writes are **clearly lopsided**, overkill for CRUD.

## 1. Why separate them?

- **Writes** need normalisation, constraints, ACID transactions.
- **Reads** need speed, multi-dimensional filters, full-text, and often want **denormalised** data.
- With one model for both, a dashboard query joining 8 tables **competes for resources** with write transactions.

## 2. What levels of adoption are there?

| Level | How | Fits |
|---|---|---|
| 1 | Same DB, separate classes: JPA entities for writes, DTOs + dedicated SQL for reads | Most projects |
| 2 | Same DB, dedicated tables or materialized views for reads | Reports, summary pages |
| 3 | Two stores: PostgreSQL for writes, Elasticsearch/MongoDB for reads, synced via Kafka/Debezium | Reads hundreds of times writes, search needed |
| 4 | CQRS + event sourcing: the write store is a sequence of events, the read store is a projection | Audit, rebuilding state |

Start at the lowest level that solves the problem.

## 3. Just placed an order and the list doesn't show it?

That's **eventual consistency** between the two models. Ways to handle it:

- Return the freshly written data in the command's response.
- **Read-your-writes**: for a few seconds after a write, that user's reads go to the write side.
- Optimistic UI updates.
- Track **sync lag** as a metric with an alert.

## 4. When shouldn't you use it?

- Simple CRUD, with read/write ratios close to each other.
- A domain still changing constantly: every change means editing two models.
- A business that can't accept stale reads, even for a few seconds.

## Follow-up questions

- **Does CQRS require event sourcing?** No; most CQRS systems store current state normally.
- **What if the read model gets corrupted?** Rebuild it by replaying events or from a snapshot + CDC; have a rebuild tool ready.
- **Trap:** "Using a read replica means we're doing CQRS." A replica has the same data model; CQRS is **a different model** for the read side.

::::deep[Syncing the read side: events or CDC, and the usual bugs]
**Application events** (via an outbox) carry business meaning (`OrderShipped`) and suit cases where several services consume them. **CDC** (Debezium reading the WAL/binlog) needs no change to the write code, but its events are "row X changed column Y", so consumers must infer the business meaning.

Common bugs when building projections:

- **Non-idempotent** event handling: a duplicated event adds a total twice. Store the version or the ids of applied events.
- **Reordering** across entities on different partitions: ignore events with an older version than the one you have.
- Changing the read model's schema without a **parallel rebuild** path (build a new index, switch the alias, drop the old one).
::::
