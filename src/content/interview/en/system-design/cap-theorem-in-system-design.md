---
title: "What does CAP say, how does CAP's C differ from ACID's C, and what does quorum R + W > N give you?"
level: mid
access: pro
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
  wrong:
    - "Two nodes accepting debits on a stale balance spend the same money twice; syncing later does not bring it back."
    - "A partition is a network fault you cannot switch off. When it happens, CAP forces a choice between C and A."
    - "A feed can be a few seconds stale; a wrong balance loses real money. Availability does not always win."
---

## Short answer

When **the network between nodes breaks** (partition), a distributed system picks **Consistency** (latest value, or an error) or **Availability** (always answers). Choose **CP or AP** per flow.

```mermaid
flowchart TD
  P{"Network partition?"}
  P -->|"Yes, must be correct"| CP["CP: reject minority side"]
  P -->|"Yes, must answer"| AP["AP: answer, maybe stale"]
  P -->|"No"| EL["PACELC: latency or consistency"]
```


**3 points to say:**

1. Partitions will happen.
2. Wallet balance CP, feed AP.
3. C in CAP differs from C in ACID.

## 1. How do CP and AP differ?

Like two bank branches that lose contact: either pause withdrawals (CP), or keep allowing them and reconcile later (AP).

| | CP | AP |
|---|---|---|
| During partition | Minority side refuses | Still answers, maybe stale |
| Examples | etcd, wallet balance | Cassandra, feed, cart |

A wrong wallet balance loses real money: **better to return an error**. A feed a few seconds stale is fine.

## 2. How does quorum help?

```text
N replicas, writes wait for W nodes, reads ask R nodes
R + W > N → read and write sets overlap in at least 1 node
N=3, W=2, R=2 → still reads and writes with 1 node down
```

## 3. C in CAP vs C in ACID?

- **CAP-C**: all replicas look like one.
- **ACID-C**: data satisfies business rules, e.g. `CHECK (balance >= 0)`.

## Follow-up questions

- **No partition?** PACELC: you still trade latency for consistency.
- **Do CA systems exist?** Only a single node.
- **Trap:** "Pick 2 of 3." Correctly: during a partition, choose C or A per flow.
