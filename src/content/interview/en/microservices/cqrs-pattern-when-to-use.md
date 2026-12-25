---
title: "What is CQRS, when is it worth it, and when is it overkill?"
level: mid
access: pro
order: 280
subtopic: communication
tier: extended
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
  wrong:
    - "CQRS and event sourcing are separate patterns. CQRS works fine with two tables in the same DB."
    - "The opposite: the read model is updated after the write model, so it is usually eventually consistent."
    - "With low load and one data shape there is nothing to scale yet. Splitting early pays complexity now for a need that is not there."
---

## Short answer

**CQRS** separates the **write model** (constraints, transactions) from the **read model** (data pre-shaped for screens). It pays off when reads and writes **differ sharply**; for simple CRUD it only **doubles the complexity**.

```mermaid
flowchart TD
  U["Client"] -->|"command"| W["Write model<br/>constraints, transactions"]
  W -->|"event or CDC"| R["Read model<br/>pre-shaped for screens"]
  U -->|"query"| R
```

**3 points to say:**

1. Event sourcing is not required.
2. Pick the lowest level that works.
3. The price: reads may lag a few seconds.

## 1. Why separate them?

Like a restaurant: the kitchen (writes) needs strict process, the menu (reads) needs to be easy to scan.

- **Writes** need normalization, constraints, transactions.
- **Reads** need speed, many filters, and usually pre-joined data.

## 2. What levels are there?

| Level | How | Fits |
|---|---|---|
| 1 | Same DB, separate read and write classes | Most projects |
| 2 | Same DB, separate tables or views for reads | Reports, summary pages |
| 3 | Two stores: PostgreSQL writes, Elasticsearch reads, synced via Kafka | Reads 100× writes, search needed |
| 4 | Add event sourcing | Audit, rebuilding state |

## 3. Just placed an order but the list doesn't show it?

That is **eventual consistency**: the read side updates a few seconds later. Ways to handle it:

- Return the written data right in the response.
- For a few seconds after a write, route that user's reads to the write side.
- Track sync lag as a metric with an alert.

## Follow-up questions

- **When not to use it?** Simple CRUD, a domain still changing constantly, or a business that cannot tolerate stale reads.
- **What if the read model breaks?** Rebuild it by replaying events; have a rebuild tool ready.
- **Trap:** "Using a read replica means we do CQRS." A replica has the same data model; CQRS is a **different model** for reads.
