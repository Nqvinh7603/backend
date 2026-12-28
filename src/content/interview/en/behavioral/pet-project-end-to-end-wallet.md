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

Pick a small topic where mistakes show at once, such as an e-wallet. Build a modular monolith on one DB and split out services only when there is a reason.

```mermaid
flowchart TD
  V["Problem: an e-wallet"] --> Y["Requirements with numbers"]
  Y --> K["Modular monolith, one DB"]
  K --> Q["Hard calls: locks, outbox"]
  Q --> T["Proof: 100 parallel transfers"]
  T --> L["Lessons from splitting services"]
```

**3 points to say:**

1. A wallet forces transactions, locking and duplicate handling.
2. Splitting services loses the shared transaction.
3. A concurrency test is your evidence.

## 1. A wallet makes you handle two concurrent transfers

A wallet holds 100,000 and two transfers of 80,000 arrive at the same moment. Both read a balance of 100,000, both see enough money, and 160,000 leaves the wallet.

The topic also brings in clients that resend the same transfer, and a double-entry ledger where the entries of each transaction must sum to 0.

## 2. Modular monolith: three modules, one PostgreSQL

`wallet`, `transfer` and `ledger` are three modules in one app. A transfer locks both wallets in id order, so two transfers in opposite directions don't deadlock:

```sql
SELECT id, balance FROM wallets
WHERE id IN (7, 42) ORDER BY id FOR UPDATE;
```

Each transfer carries an idempotency key, so a resend isn't charged twice. Notifications go into an outbox table in the same transaction and are sent afterwards. As proof, run 100 parallel transfers with Testcontainers and check that the total balance hasn't changed.

## 3. Microservices lose the shared transaction

If `wallet` and `ledger` were two services with their own DBs, one transfer would need a saga, handling for network calls that fail halfway, and reconciliation. With one developer and no real load, that cost isn't worth paying yet. Keep the module boundaries clear and you can still split later.

## Follow-up questions

- **If you had to split, what goes first?** The part whose load or release cadence is very different, such as notifications.
- **What did you learn?** Describe a real mistake of yours and the fix, for example using `double` for money and moving to `BigDecimal`.
- **Trap:** Answering "I don't know Kubernetes yet" or calling microservices outdated. The interviewer is waiting for the cost of splitting, and neither answer mentions it.
