---
title: "Walk me through a pet project you designed end-to-end: the topic, the architecture, and why not microservices from day one?"
level: mid
access: pro
order: 250
tags: [pet-project, architecture, monolith]
posts: [du-an-miniwallet-vi-dien-tu, pet-project-thuc-hanh]
related: [design-e-wallet-money-transfer, booking-system-data-model, trade-off-analysis-like-senior]
---

## Short answer

Pick a small domain that tolerates no mistakes, such as an e-wallet, because it forces you to get transactions, locking, idempotency, outbox, caching and messaging right; the ledger also gives you a self-check (entries sum to the balance). Start with a modular monolith and one database, and split services only once the domain boundaries are understood and there is a concrete reason. Tell it as: problem → requirements with numbers → architecture → hard decisions and trade-offs → how you verified it → lessons.

## Deep dive

**Phased roadmap:**

| Phase | Content | What you learn |
|---|---|---|
| 1 | `wallet-service` monolith, Postgres, transfer in one transaction | Locking, isolation, idempotency |
| 2 | Redis cache, outbox, Kafka for events | Consistency between DB and messages |
| 3 | Extract `payment-service`, `notification-service` | Sagas, duplicate/late messages, tracing |

Why not microservices first: before you understand the domain, wrong boundaries are very expensive to fix; splitting early just swaps function calls for network calls that can fail, loses the shared transaction, and adds deployment and monitoring. Phase 3 makes that cost visible, and that is exactly what is worth telling in an interview.

**Justified tech choices:** Spring MVC + virtual threads for business services because JPA/JDBC are blocking and the focus is transactions; WebFlux only at the gateway and SSE endpoint, where many connections wait on I/O.

**Verification:** an integration test with Testcontainers fires 100 concurrent transfers and asserts total money is unchanged; a load test with p95; metric dashboards.

**Be transparent about AI:** state what you wrote yourself (domain logic, transaction boundaries, SQL, tests proving race safety) and what you let an agent generate (build, Docker Compose, UI), and how you reviewed and verified it.

## Tips & follow-ups

- Prepare 2–3 hard decisions with numbers; interviewers dig into those, not the tech list.
- Follow-up: "What would you change if you redid it?" Have a genuine answer showing self-assessment.
- Senior signal: name current limits (single region, no automated reconciliation) and how you'd extend it.
- **Common misconception:** more technologies make a pet project more impressive. Fewer technologies with clear reasons score better.
