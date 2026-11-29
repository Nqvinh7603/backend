---
title: "How do you know which NFR matters most? How does an e-wallet differ from a social network?"
level: mid
access: pro
order: 130
subtopic: approach
tags: [nfr, requirements, trade-off]
posts: [phong-van-system-design-quy-trinh-va-yeu-cau]
related: [functional-vs-non-functional-requirements, cap-theorem-in-system-design, design-e-wallet-money-transfer]
---

## Short answer

Ask **"which failure costs the most"**: losing money, losing data, being slow, or being down. The top NFR is the one whose violation does **the most damage**. **E-wallet**: correctness, durability and security above availability and latency. **Social network**: the reverse, **availability and latency first**, eventual consistency accepted.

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

## Summary

- The top NFR is the one that's most expensive to get wrong.
- Wallet: correctness and durability first (CP).
- Social network: availability and latency first (AP).
- Rank per flow, and say what you're sacrificing.

## Follow-up questions

- **The wallet's main DB dies?** Failover with RPO 0 needs synchronous replication, at the cost of higher write latency.
- **How do you phrase a concrete trade-off?** "The feed may miss a post for a few seconds, but it never returns an error."
- **Trap:** "Every NFR is the most important." If you won't rank them, you have no basis for trade-offs.

::::deep[Why RPO 0 makes writes slower]
RPO 0 means failover must not lose any transaction already reported as successful. For that, the primary must wait for at least one replica to confirm the write (synchronous replication, e.g. `synchronous_commit` in PostgreSQL) before answering the client. Each commit adds a network round trip: a few ms within an AZ, tens of ms across regions. Social networks usually pick asynchronous replication and accept losing a few seconds of data on failover.
::::
