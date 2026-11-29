---
title: "What is CQRS, when is it worth it, and when is it overkill?"
level: mid
access: free
order: 230
subtopic: communication
tags: [cqrs, read-model, eventual-consistency]
posts: [microservices-ranh-gioi-service, replication-primary-replica-va-tach-doc-ghi]
related: [event-driven-architecture-pros-cons, sync-vs-async-service-communication, read-your-writes-replica-routing-spring]
---

## Short answer

**CQRS** (Command Query Responsibility Segregation) separates the **write model** (commands: create, cancel an order; optimised for constraints and transactions) from the **read model** (queries: pre-aggregated data, optimised for screens). The two can share a DB or use different ones, synchronised via **events or CDC**. It pays off when reads and writes have **very different needs**; for simple CRUD it **doubles the complexity** for nothing.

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

## Summary

- Separate the write model (constraints) from the read model (speed).
- Four levels, from separate classes to event sourcing; pick the lowest that suffices.
- The price: synchronisation, eventual consistency, debugging in two places.
- Worth it with skewed read/write loads and complex queries; overkill for CRUD.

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
