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

A coordinator asks every party whether it is ready; all YES means commit, a single NO means rollback. 2PC holds locks through both phases and gets stuck if the coordinator dies in between.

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

## 1. How the prepare and commit phases work

DB A subtracts, DB B adds, and both must finish or both must be undone. If A commits first and B then fails, the money is lost. 2PC inserts a phase that asks first:

```text
Phase 1: coordinator → prepare → A, B   (each logs, holds locks, answers YES/NO)
Phase 2: all YES → commit;  any NO → rollback
```

A YES is a promise: that party must be able to commit when told to, even after a restart.

## 2. A dead coordinator leaves participants in-doubt

If the coordinator dies after A and B voted YES, A doesn't know what B was told. Committing or rolling back alone could contradict B, so all A can do is wait, a state called in-doubt. While it waits, the balance row stays locked and every other transaction that wants to change that balance waits too.

Even with no failure, locks are held across two network round trips, so throughput drops sharply when many users touch the same row. On top of that, every party has to be up for a commit to happen.

## 3. When 2PC is still a good choice

Two internal resources under low load that must be strictly correct, such as a DB and a legacy JMS queue through JTA.

Between microservices it is harder, because REST, Kafka and most NoSQL stores don't support XA, the common 2PC standard. Put data that must be correct together in one service and use an ordinary transaction, then connect the rest with saga and outbox.

## Follow-up questions

- **Why is 2PC fine in Spanner and CockroachDB?** The coordinator's state is replicated with Paxos or Raft, so when one machine dies another carries on.
- **Do distributed transactions raise TPS?** No, they cost speed to stay correct. For speed, find the bottleneck first.
- **Trap:** 2PC doesn't survive every failure. If the coordinator loses its log, someone has to decide each transaction by hand, and a wrong call leaves the two DBs out of step.
