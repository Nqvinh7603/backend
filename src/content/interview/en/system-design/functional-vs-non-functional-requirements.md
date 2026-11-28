---
title: "What is the difference between functional and non-functional requirements?"
level: junior
access: free
order: 10
tags: [requirements, nfr]
posts: [phong-van-system-design-quy-trinh-va-yeu-cau, pet-project-thuc-hanh]
related: [prioritize-nfr-wallet-vs-social-network, system-design-interview-first-10-minutes]
---

## Short answer

A **functional requirement** says **what** the system does: transfer money, shorten links, show a feed. A **non-functional requirement** (NFR) says **how well**: latency, availability, consistency, security, cost. Functional requirements shape **the API and data model**; NFRs shape **the architecture**. An NFR is only useful if it's **measurable**.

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

## Summary

- Functional: what → API, data model.
- NFR: how well → architecture.
- Every NFR needs a number and a way to measure it.
- Adding idempotency or availability later often means redoing the architecture.

## Follow-up questions

- **Which NFR matters most for system X?** Rank them and explain why; don't list them as equals.
- **What if NFRs conflict?** Name the conflict (consistency vs availability, latency vs cost) and say which one you sacrifice.
- **Trap:** "NFRs are extras for later." Adding availability or idempotency after the architecture exists usually means starting over.

::::deep[The parts of a measurable NFR]
A complete NFR has four parts: **a metric** (p95 latency, request success rate), **a threshold** (< 200 ms, 99.95%), **conditions** (500 RPS, 10 million records, peak hours), and **a measurement window** (per month, per 5 minutes). Without the load conditions, "p95 < 200 ms" can be true on a dev machine and completely false in production.
::::
