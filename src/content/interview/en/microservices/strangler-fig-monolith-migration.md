---
title: "How would you split a monolith running in production into microservices, step by step?"
level: senior
access: pro
order: 230
tags: [microservices, migration, strangler-fig]
posts: [microservices-ranh-gioi-service]
related: [monolith-vs-microservices-tradeoffs, microservice-boundaries-database-per-service, kafka-dual-write-outbox]
---

## Short answer

Modular monolith first, so boundaries are clear in code, then the strangler fig: put a gateway in front, extract pieces into services one at a time, run old and new side by side, shift traffic gradually and always keep a way back. Data moves last and most carefully: sync via CDC, shadow reads to compare results, switch reads first, then writes.

## Deep dive

### Steps

1. **Measure and pick a reason**: which parts deploy slowly because of other teams, which need independent scaling. With no measurable reason, stop at a modular monolith.
2. **Modularise inside the monolith**: packages per bounded context, ban cross-module table access (ArchUnit, Spring Modulith), talk through interfaces or in-process events.
3. **Gateway/routing in front** so you can move one route at a time.
4. **Extract a peripheral piece first** (notifications, reporting) to rehearse pipelines, observability and on-call; only then core modules many others depend on.
5. **Data**:
   - The new service reads a copy synced from the old tables via CDC (Debezium).
   - Shadow reads: call both, return the old result, log differences.
   - Switch reads to the new service; then switch writes, with the monolith reading via API or events.
   - Delete old tables/code once traffic has been zero for a while.
6. **Shift traffic gradually** with feature flags or percentage routing (1% → 10% → 100%), watching error rate and latency.

### Main risks

- Dual writes during the transition: use an outbox or CDC instead of writing to two places in code.
- A former local transaction now spans services: needs a saga, or keep that part together.
- Extracting too much at once and ending up with a distributed monolith.

## Tips & follow-ups

- Follow-up: "How do you know a piece is fully extracted?" → the monolith no longer has its code or tables, and the service deploys without coordination.
- Senior angle: every step must be reversible; write down success criteria (error rate, p99) before shifting traffic.
- Mention branch by abstraction for parts you can't split by route.
- **Common misconception:** a big-bang rewrite is faster. The old system keeps changing during the rewrite, and cutover day is a huge risk.
