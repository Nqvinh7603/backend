---
title: "What is the difference between functional and non-functional requirements?"
level: junior
access: free
order: 120
subtopic: approach
tags: [requirements, nfr]
posts: [phong-van-system-design-quy-trinh-va-yeu-cau, pet-project-thuc-hanh, kien-truc-phan-mem-thuc-dung-architectural-driver]
related: [prioritize-nfr-wallet-vs-social-network, system-design-interview-first-10-minutes, architecture-tradeoffs-with-business, avoid-overengineering-ddd-clean]
quiz:
  question: "Which of these is a non-functional requirement, written the right way?"
  options:
    - "p99 redirect under 100 ms at 10K QPS"
    - "Users can create a short link from a long URL"
    - "The system must be really fast and easy to scale"
    - "Users can transfer money between two wallets"
  answer: 0
  why: "An NFR says how well the system works and needs a measurable number. Really fast and easy to scale is an NFR but cannot be measured; creating links and transferring money are functional."
---

## Short answer

A **functional requirement** says **what** the system does; a **non-functional requirement** (NFR) says **how well**. Functional requirements drive the **API and data model**, NFRs drive the **architecture**, and an NFR only counts when it is **measurable**.

```mermaid
flowchart TD
  R["Requirements"] --> F["Functional: what?"]
  R --> N["NFR: how well?"]
  F --> A["API, data model"]
  N --> K["Architecture: cache,<br/>replication, queue"]
  N -->|"must be measurable"| M["p99 under 50 ms,<br/>99.99%"]
```

**3 points to say:**

1. **Functional**: **what** the system does (shorten a link, redirect, transfer money) → drives the **API and data model**.
2. **NFR**: **how well** (latency, availability, consistency, security, cost) → drives the **architecture**.
3. Every NFR needs **a number and a way to measure it**; idempotency or availability added later usually means **re-architecting**.

## 1. How do they differ?

| | Functional | Non-functional |
|---|---|---|
| Question | What? | How well? |
| Example | Create a short link, redirect | p99 redirect < 50 ms, 99.99% |
| Affects | API, data model, use cases | Cache, replication, sharding, queues |
| Verified by | Functional tests | Load tests, chaos tests, SLOs |

## 2. Why do NFRs drive architecture?

- Same requirement, "send a message":
  - **Internal chat for 100 people**: one Postgres and you're done.
  - **100 million online users**: WebSocket gateways, sharding, a wide-column message store.
- Architecture is the **hard-to-reverse** decisions (service boundaries, data stores, sync or async), usually driven by NFRs; design is the detail inside each part (classes, schema, API).

## 3. How do you make a vague NFR measurable?

- "Must be fast" → "**p95 < 200 ms at 500 RPS with 10 million records**".
- "Always up" → "**99.95%/month, RPO 0, RTO 15 minutes**".
- With numbers you can review the design and write load tests.

## 4. An example of a missing NFR

- A transfer API always returns 200 but occasionally **debits twice**.
- Functionally correct, but missing an NFR for **correctness/idempotency**: a resent request (retry, flaky network) must give the same result.
- That's a quality requirement, not a new feature.

## Follow-up questions

- **Which NFR matters most for system X?** Rank them and explain why; don't list them as equals.
- **What if NFRs conflict?** Name the conflict (consistency vs availability, latency vs cost) and say which one you sacrifice.
- **What is an architectural driver?** The factors that shape an architecture: core features, quality attributes, constraints (budget, mandated tech, regulation) and business goals; architecture is mostly decided by quality attributes and constraints.
- **Trap:** "NFRs are extras for later." Adding availability or idempotency after the architecture exists usually means starting over.

::::deep[The parts of a measurable NFR]
A complete NFR has four parts: **a metric** (p95 latency, request success rate), **a threshold** (< 200 ms, 99.95%), **conditions** (500 RPS, 10 million records, peak hours), and **a measurement window** (per month, per 5 minutes). Without the load conditions, "p95 < 200 ms" can be true on a dev machine and completely false in production.
::::

::::deep[The four groups of architectural drivers, and the price of each nine]
- **Key functional requirements**: the core flows (payment, booking).
- **Quality attributes**: performance, availability, security, scalability.
- **Constraints**: budget, mandated technology, regulation.
- **Business goals**: time to market, operating cost.

| SLA | Per year | Per month (30 days) |
|---|---|---|
| 99% | 3.65 days | 7.2 hours |
| 99.9% | 8.76 hours | 43.2 minutes |
| 99.99% | 52.6 minutes | 4.3 minutes |

Each extra nine usually raises cost a lot (multi-AZ, zero-downtime deploys, on-call), and serial call chains multiply: three 99.9% services in a row give about 99.7%. An SLI is what you measure, an SLO is the internal target, an SLA is a contractual promise with penalties; with error budget left you ship fast, once it's spent you prioritise stability.
::::
