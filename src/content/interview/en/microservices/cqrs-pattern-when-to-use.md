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

CQRS separates the write model (constraints, transactions) from the read model (data pre-shaped for screens). Use it when reads and writes have clearly different needs. For simple CRUD it only adds work.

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

## 1. Screens and write commands need data in different shapes

An order list screen shows the customer name, the total and the delivery status, so its `SELECT` joins four tables. Placing an order needs normalized tables, constraints and a transaction so you don't oversell stock.

Tuning one set of tables for both usually helps one side at the other's cost: every index added for the screen makes each write slower. CQRS gives each side its own model.

## 2. Split the classes first, the database later

Most projects only need separate read and write classes on the same DB. When reports or summary pages get slow, add tables or views just for reading, still in that DB.

Writing to PostgreSQL and reading from Elasticsearch is worth it only when reads far outnumber writes and you need search, because you then sync through Kafka and debug in two places. Event sourcing is a separate choice, for systems that need an audit trail or have to rebuild past state.

## 3. A new order is missing from the list

When events keep the two sides in sync, the read side can lag by a few seconds. This is eventual consistency. You can return the new order right in the response, or let that user read from the write side for a few seconds after ordering. Track the sync lag as a metric with an alert.

## Follow-up questions

- **When not to use it?** Simple CRUD, a domain still changing constantly, or a business that cannot tolerate stale reads.
- **What if the read model breaks?** Rebuild it by replaying events or reloading from the write DB; have a rebuild tool ready.
- **Trap:** Having a read replica doesn't mean you do CQRS. A replica copies the primary's tables as they are, so a slow join is still a join there.
