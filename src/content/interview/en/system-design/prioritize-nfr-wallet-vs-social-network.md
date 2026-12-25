---
title: "How do you know which NFR matters most? How does an e-wallet differ from a social network?"
level: mid
access: pro
order: 130
subtopic: approach
tier: extended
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
  wrong:
    - "A cached balance can be stale and allow spending money that is not there. A wallet accepts slower to stay correct."
    - "A social network survives a feed a few seconds old. In a wallet, diverging balances mean double spending."
    - "Cost is always a constraint, but one wrongly recorded transaction costs far more than infrastructure."
---

## Short answer

Ask **"what is most expensive to get wrong"**. **E-wallet**: correctness and durability above availability; **social network**: **availability and latency first**.

```mermaid
flowchart TD
  Q{"Which failure<br/>costs most?"} -->|"money lost or doubled"| W["Wallet: correctness,<br/>durability first"]
  Q -->|"feed won't load"| S["Social network:<br/>availability, latency"]
  W --> CP["CP: reject rather<br/>than write wrong"]
  S --> AP["AP: eventual consistency"]
```


**3 points to say:**

1. Ask the consequence of each failure type.
2. Wallet: better to refuse than to write wrong.
3. Rank per flow.

## 1. NFR order for the two systems?

Like a bank versus a café: the bank would rather close than miscount money; the café would rather serve a bit slowly than close.

| Rank | E-wallet | Social network |
|---|---|---|
| 1 | Correctness: no lost or doubled money | Availability: feed always opens |
| 2 | Durability + audit | Latency: p99 < 200 ms |
| 3 | Security | Scalability for viral posts |
| 4 | Availability | Consistency: likes a few seconds late |

## 2. What architecture follows?

- **Wallet**: ACID transactions, double-entry ledger, synchronous replication; when the network splits, **refuse** (CP).
- **Social network**: multi-layer caches, async fan-out, lagging replicas are fine (AP).

## 3. Does one system have a single order?

No: **rank per flow**. In a wallet, transaction history can come from a lagging replica; the balance during a transfer cannot.

## Follow-up questions

- **The wallet's main DB dies?** Lossless failover needs synchronous replication, at the cost of slower writes.
- **Stating a concrete trade-off?** "The feed may miss a post for a few seconds, but never errors."
- **Trap:** "Every NFR is the most important." Without ranking there's no basis for trade-offs.
