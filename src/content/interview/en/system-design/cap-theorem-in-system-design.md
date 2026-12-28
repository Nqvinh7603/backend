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

When the network between nodes breaks (a partition), a distributed system has to choose: return the latest data or an error (Consistency, CP), or always answer, perhaps with old data (Availability, AP). Make the choice per business flow.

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

## 1. In a network partition, a wallet picks CP and a feed picks AP

Three nodes hold the same wallet balance of 100,000 VND, then node A loses contact with B and C. One debit of 80,000 arrives at A and another debit of 80,000 arrives at B. If both sides accept, the customer spends 160,000 out of 100,000.

A CP system (such as etcd) makes A refuse the write because A is on the minority side, and only B and C carry on. The customer sees an error but the money is right, so wallet balances go this way. A feed or a cart picks AP (such as Cassandra): every node answers and they sync once the network is back. A post that is a few seconds old does no harm.

## 2. Quorum R + W > N makes a read meet the latest write

```text
N replicas, writes wait for W nodes, reads ask R nodes
R + W > N → read and write sets overlap in at least 1 node
N=3, W=2, R=2 → still reads and writes with 1 node down
```

If a write lands on A and B and a read asks B and C, B has the new value; the client compares versions and takes it. With W=1 and R=1 you could write to A, read from C and get old data.

## 3. The C in CAP is a different thing from the C in ACID

CAP's C is about replicas: a read on any node sees the latest write. ACID's C is about data rules: after a transaction `CHECK (balance >= 0)` still holds.

## Follow-up questions

- **What if there is no partition?** PACELC says you still choose between latency and consistency.
- **Do CA systems exist?** Only on a single node.
- **Trap:** Describing CAP as "pick 2 of 3" is inaccurate. Partitions happen on their own; all you choose is C or A when one does.
