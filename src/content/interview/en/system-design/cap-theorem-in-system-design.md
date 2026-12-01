---
title: "What does CAP say, how does CAP's C differ from ACID's C, and what does quorum R + W > N give you?"
level: mid
access: free
order: 430
subtopic: scale-reliability
tags: [cap, consistency, distributed-systems]
posts: [nguyen-tac-scalability-performance-availability]
related: [prioritize-nfr-wallet-vs-social-network, availability-99-5-to-99-95]
quiz:
  question: "During a network partition, what should the e-wallet balance debit flow do?"
  options:
    - "AP: every node accepts writes and syncs once the network heals"
    - "Ignore the partition, since CAP lets you have C, A and P together"
    - "AP like the feed, since availability always matters most"
    - "CP: return an error rather than debit against a stale balance"
  answer: 3
  why: "Partitions will happen, so choose C or A per flow. A wrong wallet balance loses real money, so it is CP; a feed can be AP because seconds-old data does no harm."
---

## Short answer

During a **network partition**, a distributed system must choose **Consistency** (every read sees the latest write, or errors) or **Availability** (every live node answers). Partitions are unavoidable, so the real choice is **CP or AP during the failure**, per flow.

```mermaid
flowchart TD
  P{"Network partition?"}
  P -->|"Yes, must be correct"| CP["CP: reject minority side"]
  P -->|"Yes, must answer"| AP["AP: answer, maybe stale"]
  P -->|"No"| EL["PACELC: latency or consistency"]
```

**3 points to say:**

1. Not "pick 2 of 3": **partitions will happen**, so choose C or A **per data flow** (wallet balance CP, feed AP).
2. **PACELC**: even without partitions you trade **latency for consistency**; quorum **R + W > N** lets reads see the latest write (with caveats).
3. **C in CAP** is linearizability across replicas, unlike **C in ACID** (data satisfies business constraints).

## 1. How do CP and AP differ?

| | CP | AP |
|---|---|---|
| During a partition | Refuses reads/writes on the minority side | Keeps answering, possibly stale |
| Examples | ZooKeeper, etcd, wallet balances | Cassandra (default), DNS, feeds, shopping carts |
| Cost | Temporary loss of availability | Conflicts reconciled later |

One system chooses **differently per data type**: balances CP, transaction history or notifications AP.

## 2. What about when there's no partition? (PACELC)

- **PACELC**: with no partition (Else), you still trade **Latency** for **Consistency**.
- Example: synchronous replication to another region gives consistency, but each write costs tens of extra ms.

## 3. How does a quorum work?

```text
N replicas, writes wait for W nodes, reads ask R nodes
R + W > N  → read set and write set always share at least 1 node
N=3, W=2, R=2 (QUORUM) → survives losing 1 node for reads and writes
W=1, R=1   → fastest, only eventual consistency
```

## 4. How does CAP's C differ from ACID's C?

- **CAP-C**: linearizability, all replicas behave like one.
- **ACID-C**: data satisfies business rules: constraints, foreign keys, `CHECK (balance >= 0)`.
- A system can be linearizable and still break business rules, and vice versa.

## Follow-up questions

- **Does a quorum guarantee strict linearizability?** Not quite (see the fold).
- **Do CA systems exist?** Only a single node; once there's a network, you live with P.
- **Trap:** "Pick 2 of 3." The accurate phrasing is "when a partition happens, choose C or A per flow".

::::deep[Why a quorum still isn't linearizable]
R + W > N guarantees overlap only **if** versions are compared correctly. What breaks it: **sloppy quorums** and **hinted handoff** (writes temporarily go to nodes outside the N set when a primary node is down), **last-write-wins** on timestamps when node clocks drift, and reads overlapping a write that succeeded on only some nodes. Real linearizability needs a consensus protocol like Raft/Paxos (etcd, ZooKeeper).
::::
