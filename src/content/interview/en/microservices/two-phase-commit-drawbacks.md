---
title: "How does two-phase commit (2PC) work, and why do microservices rarely use it?"
level: mid
access: free
order: 410
subtopic: distributed-transactions
tags: [distributed-transaction, 2pc, xa]
posts: [distributed-transaction-saga-2pc-outbox]
related: [saga-orchestration-vs-choreography, kafka-dual-write-outbox, saga-isolation-semantic-lock-tcc]
quiz:
  question: "A 2PC coordinator dies right after every participant voted YES on `prepare`. What state are the participants in?"
  options:
    - "They commit on their own after a timeout, since all agreed"
    - "They roll back at once, data goes back, nothing lost"
    - "Stuck in-doubt, still holding locks until the coordinator returns"
    - "They elect one participant as the new coordinator and commit"
  answer: 2
  why: "After voting YES a participant may not decide alone, since it does not know whether others got commit or rollback, so it holds its locks and waits. This blocking is the main reason microservices rarely use 2PC."
---

## Short answer

**2PC**: the coordinator sends `prepare` to every participant; if all vote YES it sends `commit`, on any NO or timeout it sends `rollback`. Drawbacks: **locks held across both phases**, latency set by the **slowest** participant, and **blocking** when the coordinator dies after prepare; Kafka and REST **don't support XA**.

```mermaid
sequenceDiagram
  Coordinator->>A: prepare
  Coordinator->>B: prepare
  A-->>Coordinator: YES, holds locks
  B-->>Coordinator: YES, holds locks
  Note over A,B: Coordinator dies here, all stuck
  Coordinator->>A: commit
  Coordinator->>B: commit
```

**3 points to say:**

1. **2PC**: the coordinator sends **prepare**, all YES → **commit**, any NO or timeout → **rollback**.
2. Drawbacks: **locks held through both phases**, as slow as the **slowest** participant, **blocked** (in-doubt transactions) if the coordinator dies after prepare.
3. REST, Kafka and most NoSQL have **no XA**; in microservices keep each invariant inside one service and use **saga + outbox** for the rest.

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

## Follow-up questions

- **Does 3PC fix blocking?** It reduces it in the theoretical model but can't handle network partitions; almost never used in practice.
- **Why is 2PC fine in Spanner, CockroachDB?** They combine 2PC with Paxos/Raft so the coordinator isn't a single point of failure.
- **Trap:** "2PC guarantees consistency under every failure." A coordinator that loses its log, or heuristic commits, can still leave divergent state.

::::deep[What a heuristic commit is]
When a participant has waited too long for a decision (the coordinator is gone), some systems let an administrator or the participant itself **decide** commit or rollback to release locks: a heuristic decision. If it guesses differently from the coordinator's real decision, the parties diverge and need manual repair. That's why "2PC guarantees atomicity" only holds if the coordinator and its log eventually recover.
::::
