---
title: "How does two-phase commit (2PC) work, and why do microservices rarely use it?"
level: mid
access: free
order: 140
tags: [distributed-transaction, 2pc, xa]
posts: [distributed-transaction-saga-2pc-outbox]
related: [saga-orchestration-vs-choreography, kafka-dual-write-outbox, saga-isolation-semantic-lock-tcc]
---

## Short answer

The coordinator sends `prepare` to every participant; if all vote yes it sends `commit`, if any votes no or times out it sends `rollback`. Drawbacks: locks are held through both phases, latency follows the slowest participant, and it blocks if the coordinator dies after prepare. Microservices rarely use it because Kafka and partners' REST APIs don't support XA, and it forces services to be up together, which defeats autonomy.

## Deep dive

```text
Phase 1: coordinator -> prepare -> A, B   (each writes redo/undo, holds locks, votes YES/NO)
Phase 2: all YES -> commit;  any NO -> rollback
```

Problems:
- **Blocking**: a participant that voted YES must wait for the decision; if the coordinator dies, rows stay locked until it recovers (in-doubt transactions).
- **Long locks**: locks span at least two network round trips; under contention throughput collapses.
- **Availability multiplies**: every participant must be up at once.
- **Limited support**: XA exists in PostgreSQL (`PREPARE TRANSACTION`), MySQL, JMS; not in REST, most NoSQL stores, or Kafka.

In Java: JTA with Atomikos/Narayana. Reasonable for two resources inside one internal system, low load, where strict atomicity is required (e.g. DB + legacy JMS).

### "Let's use distributed transactions to raise TPS"?

Distributed transactions are about correctness (atomicity), not speed. They only avoid slowing you down when data is well partitioned and lock contention is low; if transactions fight over the same resources, more nodes only add round trips and lock hold time. Ask what the real bottleneck is (contention, I/O, CPU) before choosing sharding, caching or a redesign.

## Tips & follow-ups

- Follow-up: "Does 3PC fix blocking?" → in theory it reduces it, but it doesn't survive network partitions and is barely used in practice.
- Distinguish: distributed databases (Spanner, CockroachDB) combine 2PC with Paxos/Raft so the coordinator isn't a single point of failure.
- Senior angle: instead of 2PC, draw boundaries so critical invariants live in one service; use saga + outbox for the rest.
- **Common misconception:** 2PC guarantees consistency under every failure. A coordinator that loses its log or a heuristic commit still leaves divergent state.
