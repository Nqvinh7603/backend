---
title: "How do you know which NFR matters most? How does an e-wallet differ from a social network?"
level: mid
access: pro
order: 130
subtopic: approach
tags: [nfr, requirements, trade-off]
posts: [phong-van-system-design-quy-trinh-va-yeu-cau]
related: [functional-vs-non-functional-requirements, cap-theorem-in-system-design, design-e-wallet-money-transfer]
quiz:
  question: "You are asked to design an e-wallet. Which NFR ranks first?"
  options:
    - "Lowest possible latency, even if balances come from a cache"
    - "Availability above all, accepting eventual consistency like a social network"
    - "Lowest infrastructure cost, since a wallet gets few requests"
    - "Correctness and durability: reject rather than write something wrong"
  answer: 3
  why: "Ask what is most expensive to get wrong: for a wallet, a wrong or lost transaction loses real money. Availability first is the social-network ordering, where a feed seconds old does no harm."
---

## Short answer

Ask **"which failure is most expensive"**: the top NFR is the one whose violation causes **the most damage**. **E-wallet**: correctness, durability and security above availability; **social network**: **availability and latency first**, eventual consistency accepted.

```mermaid
flowchart TD
  Q{"Which failure<br/>costs most?"} -->|"money lost or doubled"| W["Wallet: correctness,<br/>durability first"]
  Q -->|"feed won't load"| S["Social network:<br/>availability, latency"]
  W --> CP["CP: reject rather<br/>than write wrong"]
  S --> AP["AP: eventual consistency"]
```

**3 points to say:**

1. Find the order by asking the **consequence** of each failure type, the **regulations**, and the read/write ratio.
2. Wallet: **ACID, double-entry, synchronous replication**; under a network partition **reject rather than write wrong** (CP).
3. Social network: multi-layer caches, async fan-out (AP); **rank per flow** and say clearly what you sacrifice.

## 1. NFR order for the two systems?

| Rank | E-wallet | Social network |
|---|---|---|
| 1 | Correctness: no lost or doubled money | Availability: the feed always opens |
| 2 | Durability + audit (RPO = 0) | Latency: feed read p99 < 200 ms |
| 3 | Security, fraud prevention | Scalability for viral peaks |
| 4 | Availability | Consistency: likes a few seconds late are fine |
| 5 | Latency | Storage cost |

## 2. What architecture follows from that order?

- **E-wallet**: a relational DB with ACID transactions, a double-entry ledger, idempotency keys, synchronous replication; during a partition, **better to refuse than to write wrongly** (CP).
- **Social network**: multi-layer caches, async fan-out, batched counters, read replicas that may lag (AP).

## 3. How do you find the order in an interview?

- Ask about the **consequences** of each kind of failure.
- **Regulation** (financial data).
- **Read/write ratio**, and what users will tolerate.

## 4. Does one system have a single order?

- No: **rank per flow**.
- In the wallet: transaction history can come from a **lagging replica**; the balance during a transfer **cannot**.

## Follow-up questions

- **The wallet's main DB dies?** Failover with RPO 0 needs synchronous replication, at the cost of higher write latency.
- **How do you phrase a concrete trade-off?** "The feed may miss a post for a few seconds, but it never returns an error."
- **Trap:** "Every NFR is the most important." If you won't rank them, you have no basis for trade-offs.

::::deep[Why RPO 0 makes writes slower]
RPO 0 means failover must not lose any transaction already reported as successful. For that, the primary must wait for at least one replica to confirm the write (synchronous replication, e.g. `synchronous_commit` in PostgreSQL) before answering the client. Each commit adds a network round trip: a few ms within an AZ, tens of ms across regions. Social networks usually pick asynchronous replication and accept losing a few seconds of data on failover.
::::
