---
title: "How does two-phase commit (2PC) work, and why do microservices rarely use it?"
level: mid
access: pro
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
  wrong:
    - "A participant cannot know whether the coordinator decided commit or abort. Committing alone may contradict another participant."
    - "Voting YES is a promise to commit. Rolling back alone while another may have been told to commit splits the data."
    - "Standard 2PC has no election step. Participants just wait, which is why it is called a blocking protocol."
---

## Short answer

**2PC** (two-phase commit): the coordinator asks every party "ready?"; all YES means commit, any NO means rollback. Drawbacks: **locks held through both phases**, and parties **get stuck** when the coordinator dies after everyone said YES.

```mermaid
sequenceDiagram
  Coordinator->>A: prepare
  Coordinator->>B: prepare
  A-->>Coordinator: YES, holds lock
  B-->>Coordinator: YES, holds lock
  Note over A,B: Coordinator dies now and they are stuck
  Coordinator->>A: commit
  Coordinator->>B: commit
```

**3 points to say:**

1. Locks held across network round trips.
2. A dead coordinator leaves parties stuck.
3. Microservices use saga + outbox.

## 1. How do the two phases run?

Like a wedding: the officiant asks both "do you agree?". If both said "yes" and the officiant faints before pronouncing, nobody dares decide whether they're married.

```text
Phase 1: coordinator → prepare → A, B   (each logs, holds locks, answers YES/NO)
Phase 2: all YES → commit;  any NO → rollback
```

## 2. What's wrong with 2PC?

- **Blocking**: a party that said YES can't decide alone, since it doesn't know if others got commit or rollback; it holds locks until the coordinator returns.
- **Long locks**: under contention, throughput drops sharply.
- **Availability is a product**: every party must be up together.
- REST, Kafka and most NoSQL stores **don't support XA** (the 2PC standard).

## 3. When does 2PC still fit?

- Two internal resources, low load, strict atomicity needed (DB + legacy JMS via JTA).
- In microservices: keep consistency rules inside **one service**, and use **saga + outbox** for the rest.

## Follow-up questions

- **Why does 2PC work in Spanner and CockroachDB?** They combine 2PC with Raft/Paxos so the coordinator is not a single point of failure.
- **Use distributed transactions to raise TPS?** No: they are for correctness, not speed; find the real bottleneck first.
- **Trap:** "2PC guarantees consistency under every failure." A coordinator losing its log still leaves mismatched state.
