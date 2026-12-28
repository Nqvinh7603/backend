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

Ask which kind of failure does the most damage. An e-wallet puts correctness and durability above availability, because a mistake loses money. A social network puts availability and latency first.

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

## 1. Rank NFRs by what a failure costs

A 500,000 VND transfer times out, the app sends it again, and the wallet charges twice. The user has lost real money. After the same timeout on a social network, they only need to reload the feed.

So a wallet ranks correctness first, then durability with an audit trail, then security, and only then availability. A social network first needs the feed to open every time, followed by latency (say p99 < 200 ms) and room for viral posts. Consistency comes last, since a like count a few seconds behind is acceptable.

## 2. The wallet picks CP, the social network picks AP

The wallet records each transfer in an ACID transaction, in a double-entry ledger, with synchronous replication. When the network between nodes breaks, the side that can't be sure its data is current refuses the transaction.

The social network uses several layers of cache, asynchronous fan-out and replicas that may lag. During a network split each side keeps serving the feed it has.

## 3. Each flow in a wallet has its own order

The transaction history screen can read from a replica that is a second behind, so availability ranks higher there. A transfer has to read and lock the balance on the primary, because a stale balance lets someone spend more than they have.

## Follow-up questions

- **What if the wallet's main DB dies?** Failover without losing transactions needs synchronous replication, and each write gets slower in exchange.
- **How do you state a concrete trade-off?** "The feed may miss a post for a few seconds, but it still opens when a replica dies."
- **Trap:** Say every NFR matters equally and, once the network splits, you have no basis for choosing between refusing a transaction and serving stale data.
