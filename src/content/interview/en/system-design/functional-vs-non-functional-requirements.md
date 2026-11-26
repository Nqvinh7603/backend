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

Functional requirements describe what the system does: transfer money, shorten a link, show a feed. Non-functional requirements (NFRs) describe how well it does it: latency, availability, consistency, security, cost. Functional requirements drive the API and data model; NFRs drive the architecture. An NFR is only useful when it is measurable.

## Deep dive

Two systems with the same functional requirement, "send a message", can have completely different architectures: an internal chat for 100 people runs on one Postgres, while 100 million concurrent users need a WebSocket gateway, sharding and a wide-column message store. The NFRs make that difference.

| | Functional | Non-functional |
|---|---|---|
| Question | What does it do? | How well? |
| Example | Create short link, redirect | p99 redirect < 50 ms, 99.99% |
| Impact | API, data model, use cases | Cache, replication, sharding, queues |
| Verified by | Functional tests | Load tests, chaos tests, SLOs |

Turn vague NFRs into measurable ones: "must be fast" becomes "p95 < 200 ms at 500 RPS with 10 million rows"; "always up" becomes "99.95%/month, RPO 0, RTO 15 minutes". Only with numbers can you review a design and write a load test.

A classic example: a transfer API always returns 200 but occasionally debits twice. The functionality is right, but a correctness/idempotency NFR is missing: a resent request (retry, flaky network) must produce the same result. That is a quality requirement, not a new feature.

Architecture is the set of hard-to-reverse decisions (service boundaries, data stores, sync vs async), usually driven by NFRs; design is the detail inside each part (classes, schema, API).

## Tips & follow-ups

- Always attach a number and a measurement method to each NFR (metric, threshold, load condition).
- Common follow-up: "Which NFR matters most for system X?" A good answer ranks them and explains why.
- Senior signal: point out conflicting NFRs (consistency vs availability, latency vs cost) and say which one you sacrifice.
- **Common misconception:** NFRs are an afterthought. Adding availability or idempotency after the architecture is set often means starting over.
