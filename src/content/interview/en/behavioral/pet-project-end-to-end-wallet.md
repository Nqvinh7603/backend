---
title: "Walk me through a pet project you designed end-to-end: the topic, the architecture, and why not microservices from day one?"
level: mid
access: pro
order: 240
subtopic: project-stories
tier: extended
tags: [pet-project, architecture, monolith]
posts: [du-an-miniwallet-vi-dien-tu, pet-project-thuc-hanh]
related: [design-e-wallet-money-transfer, booking-system-data-model, trade-off-analysis-like-senior]
quiz:
  question: "For a wallet pet project, the interviewer asks why you did not start with microservices. What is a strong answer?"
  options:
    - "Microservices are outdated; even big companies dropped them"
    - "Monolith first, split with a reason; splitting loses the shared transaction"
    - "I do not know Kubernetes yet, so I left it for later"
    - "Microservices are always slower than a monolith at any load"
  answer: 1
  why: "A strong answer gives the reason and the cost of splitting: network calls can fail, the shared transaction is gone, you need sagas. Saying outdated or I do not know it yet shows no trade-off."
  wrong:
    - "Microservices are still widely used. Calling them outdated is false and names no trade-off."
    - "That is a reason about you, not about the design. Microservices do not require Kubernetes either."
    - "The word always is false: network calls add latency, but splitting lets the loaded part scale alone."
---

## Short answer

Pick a domain that's **small but can't be wrong**, like an **e-wallet**: it forces correct transactions, locking, idempotency and an outbox. Start with a **modular monolith** on one DB and split services only for a reason.

```mermaid
flowchart TD
  V["Problem: an e-wallet"] --> Y["Requirements with numbers"]
  Y --> K["Modular monolith, one DB"]
  K --> Q["Hard calls: locks, outbox"]
  Q --> T["Proof: 100 parallel transfers"]
  T --> L["Lessons from splitting services"]
```

**3 points to say:**

1. A small topic that can't be wrong.
2. Monolith first, split for a reason.
3. Evidence that it works.

## 1. Why an e-wallet?

Like learning to drive on a practice course with slopes, lines and tight turns: small, but every hard situation is there. An e-wallet is small yet forces you to handle concurrent transfers, double charges, and a double-entry ledger that checks itself (all entries sum to 0).

## 2. How do you present the architecture?

- **Requirements with numbers**: e.g. 100 parallel transfers with no balance drift, API p95 under 200 ms.
- **Modular monolith**: clearly separated `wallet`, `transfer`, `ledger` modules in one app, one PostgreSQL.
- **Hard calls**: lock wallet rows in id order to avoid deadlocks; an idempotency key per transfer; an outbox for notifications.
- **Proof**: a 100-parallel-transfer test with Testcontainers, checking the total balance doesn't change.

## 3. Why not microservices from day one?

Splitting services **loses the shared transaction**: a transfer across two services needs a saga, network-failure handling and reconciliation. For one person with no real load, that price isn't worth it. Clear module boundaries make splitting easy later.

## Follow-up questions

- **If you had to split, what goes first?** The part with very different load or release cadence, e.g. notifications.
- **What did you learn?** Name a real mistake, e.g. using `double` for money at first.
- **Trap:** answering "microservices are outdated" or "I don't know Kubernetes yet"; neither shows a trade-off.
