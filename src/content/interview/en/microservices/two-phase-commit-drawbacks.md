---
title: "How does two-phase commit (2PC) work, and why do microservices rarely use it?"
level: mid
access: free
order: 410
subtopic: distributed-transactions
tags: [distributed-transaction, 2pc, xa]
posts: [distributed-transaction-saga-2pc-outbox]
related: [saga-orchestration-vs-choreography, kafka-dual-write-outbox, saga-isolation-semantic-lock-tcc]
---

## Short answer

**2PC** (two-phase commit): the coordinator sends `prepare` to every participant; if all say yes it sends `commit`, if any says no or times out, `rollback`. Drawbacks: **locks held across both phases**, latency set by **the slowest** participant, and **blocking** when the coordinator dies after prepare. Microservices rarely use it because Kafka and partners' REST APIs **don't support XA**, and it forces services to be up together.

## 1. How do the two phases work?

```text
Phase 1: coordinator → prepare → A, B   (each writes redo/undo, holds locks, answers YES/NO)
Phase 2: all YES → commit;  any NO → rollback
```

## 2. What's wrong with 2PC?

- **Blocking**: a participant that voted YES must wait for the decision; if the coordinator dies, rows stay locked until it recovers (**in-doubt transactions**).
- **Long locks**: held across at least two network round trips; high contention collapses throughput.
- **Availability is a product**: every party must be up at once.
- **Limited support**: XA exists in PostgreSQL (`PREPARE TRANSACTION`), MySQL, JMS; **not** in REST, most NoSQL, Kafka.

## 3. When is 2PC still reasonable?

- In Java: **JTA** with Atomikos/Narayana.
- Two resources in **the same internal system**, low load, needing absolute atomicity (e.g. a DB + legacy JMS).

## 4. "Use distributed transactions to raise TPS"?

- Distributed transactions are for **correctness** (atomicity), **not speed**.
- They only avoid slowing you down when data is well partitioned with little lock contention.
- If transactions contend for the same resources, more nodes just add round trips and lock time.
- Ask what **the real bottleneck** is (contention, I/O, CPU), then choose sharding, caching or a redesign.

## Summary

- 2PC: prepare, then commit/rollback.
- Long locks, as slow as the slowest party, blocks if the coordinator dies.
- No XA in REST, Kafka, most NoSQL.
- Microservices: keep key invariants in one service, use saga + outbox for the rest.

## Follow-up questions

- **Does 3PC fix blocking?** It reduces it in the theoretical model but can't handle network partitions; almost never used in practice.
- **Why is 2PC fine in Spanner, CockroachDB?** They combine 2PC with Paxos/Raft so the coordinator isn't a single point of failure.
- **Trap:** "2PC guarantees consistency under every failure." A coordinator that loses its log, or heuristic commits, can still leave divergent state.

::::deep[What a heuristic commit is]
When a participant has waited too long for a decision (the coordinator is gone), some systems let an administrator or the participant itself **decide** commit or rollback to release locks: a heuristic decision. If it guesses differently from the coordinator's real decision, the parties diverge and need manual repair. That's why "2PC guarantees atomicity" only holds if the coordinator and its log eventually recover.
::::
