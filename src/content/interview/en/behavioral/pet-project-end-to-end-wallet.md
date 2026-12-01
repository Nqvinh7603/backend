---
title: "Walk me through a pet project you designed end-to-end: the topic, the architecture, and why not microservices from day one?"
level: mid
access: pro
order: 210
subtopic: project-stories
tags: [pet-project, architecture, monolith]
posts: [du-an-miniwallet-vi-dien-tu, pet-project-thuc-hanh]
related: [design-e-wallet-money-transfer, booking-system-data-model, trade-off-analysis-like-senior]
quiz:
  question: "For a wallet pet project, the interviewer asks why you did not start with microservices. What is a strong answer?"
  options:
    - "Microservices are outdated; even big companies dropped them"
    - "Monolith first, split with a reason; splitting loses the shared transaction"
    - "I do not know Kubernetes yet, so I left it for later"
    - "Microservices are always slower than a monolith at any load"
  answer: 1
  why: "A strong answer gives the reason and the cost of splitting: network calls can fail, the shared transaction is gone, you need sagas. Saying outdated or I do not know it yet shows no trade-off."
---

## Short answer

Pick a domain that is **small but can't be wrong**, like an **e-wallet**: it forces correct transactions, locks, idempotency and an outbox, and the ledger **checks itself**. Start with a **modular monolith** on one DB and split services only when there is a reason.

```mermaid
flowchart TD
  V["Problem: an e-wallet"] --> Y["Requirements with numbers"]
  Y --> K["Modular monolith, one DB"]
  K --> Q["Hard calls: locks, outbox"]
  Q --> T["Proof: 100 parallel transfers"]
  T --> L["Lessons from splitting services"]
```

**3 points to say:**

1. An e-wallet is **small but can't be wrong**: it forces transactions, locks, idempotency, an outbox; **ledger entries add up to the balance**.
2. **Monolith first**, split only with a reason; tell **the cost of splitting**: network calls that fail, no shared transaction, sagas.
3. Every technology has **a reason it was chosen**; prove it with a **race test** (total money unchanged) and a **load test** with p95.

## 1. What's the phased roadmap?

| Phase | Content | What you learn |
|---|---|---|
| 1 | `wallet-service` monolith, Postgres, transfers in one transaction | Locks, isolation, idempotency |
| 2 | Redis cache, outbox, Kafka for events | Consistency between DB and messages |
| 3 | Split out `payment-service`, `notification-service` | Sagas, duplicate/late messages, tracing |

## 2. Why not microservices from day one?

- Without understanding the domain, **wrong boundaries are very expensive** to fix.
- Splitting early swaps function calls for **network calls that can fail**, loses the shared transaction, adds deploys and monitoring.
- Phase 3 makes that cost visible, and **that's exactly what's worth telling** in an interview.

## 3. Choose technology with reasons

- **Spring MVC + virtual threads** for business services: JPA/JDBC is blocking, and transactions are the focus.
- **WebFlux** only at the gateway and SSE endpoints, where many connections wait on I/O.

## 4. How do you verify it?

- Integration tests with **Testcontainers**: fire **100 parallel transfers** and assert **the total money is unchanged**.
- Load tests with p95; a metrics dashboard.

## 5. If you used AI, how do you say so?

- Be clear about what **you wrote**: domain logic, transaction boundaries, SQL, the tests proving race safety.
- What **an agent generated**: build, Docker Compose, UI; and how you reviewed and verified it.

## Follow-up questions

- **What would you change if you redid it?** Have a real answer that shows self-assessment.
- **Current limits?** Name them (single region, no automated reconciliation yet) and how you'd extend.
- **Trap:** "More technologies make a more impressive pet project." Fewer technologies you can justify score better.

::::deep[Prepare 2–3 hard decisions to be drilled on]
Interviewers dig into decisions, not technology lists. Prepare each with the same frame: context, options considered, numbers (e.g. "optimistic lock retries hit 3% at 200 TPS, so we switched to `FOR UPDATE`"), the cost you accepted, and the signal that would make you revisit it. Good examples: pessimistic vs optimistic locking, outbox vs sending to Kafka inside the transaction, when to split notifications into their own service.
::::
