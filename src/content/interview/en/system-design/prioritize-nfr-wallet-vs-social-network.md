---
title: "How do you know which NFR matters most? How does an e-wallet differ from a social network?"
level: mid
access: pro
order: 30
tags: [nfr, requirements, trade-off]
posts: [phong-van-system-design-quy-trinh-va-yeu-cau]
related: [functional-vs-non-functional-requirements, cap-theorem-in-system-design, design-e-wallet-money-transfer]
---

## Short answer

Ask "which failure is most expensive": lost money, lost data, slowness or downtime. The most important NFR is the one whose violation hurts users and the business most. An e-wallet ranks correctness/consistency, durability and security above availability and latency; a social network does the opposite, putting availability and latency first and accepting eventual consistency.

## Deep dive

| Rank | E-wallet | Social network |
|---|---|---|
| 1 | Correctness: never lose or duplicate money | Availability: the feed always loads |
| 2 | Durability + audit (RPO = 0) | Latency: feed read p99 < 200 ms |
| 3 | Security, fraud prevention | Scalability for viral peaks |
| 4 | Availability | Consistency: likes lagging a few seconds is fine |
| 5 | Latency | Storage cost |

The ranking leads straight to the architecture. E-wallet: a relational database with ACID transactions, a double-entry ledger, idempotency keys, synchronous replication; during a network partition it would rather reject a transaction than write it wrong (CP). Social network: multi-level caches, asynchronous fan-out, batched counters, read replicas that may lag (AP).

How to find the ranking in an interview: ask about the consequences of each kind of failure, regulation (financial data), read/write ratio and what users tolerate. A system usually has parts with different NFRs: in a wallet, the transaction history screen can read from a lagging replica, but the balance used for a transfer cannot.

## Tips & follow-ups

- Senior signal: rank NFRs per flow, not one order for the whole system.
- Follow-up: "What if the wallet's primary database dies?" Failover with RPO 0 needs synchronous replication, which costs write latency.
- State what you sacrifice: "the feed may miss a post for a few seconds, but it never returns an error".
- **Common misconception:** every NFR is "the most important". If you can't rank them, you have no basis for trade-offs.
