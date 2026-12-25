---
title: "Sagas lack isolation: how do you prevent lost updates, and when would you use TCC instead?"
level: senior
access: max
order: 430
subtopic: distributed-transactions
tier: extended
tags: [saga, tcc, isolation, concurrency]
posts: [distributed-transaction-saga-2pc-outbox]
related: [saga-orchestration-vs-choreography, two-phase-commit-drawbacks, idempotency-key-external-call-timeout]
quiz:
  question: "An order saga is midway when a cancel saga runs in parallel and overwrites the same order's state. Which countermeasure fits?"
  options:
    - "Wrap the whole saga in one DB transaction to get isolation"
    - "Raise each service's isolation level to SERIALIZABLE"
    - "Semantic lock: a `*_PENDING` state with a timeout blocks other sagas"
    - "Run compensation as soon as another saga touches the same order"
  answer: 2
  why: "Each saga step commits on its own, so a local isolation level cannot hide intermediate state between steps. A semantic lock marks the order as in progress so other sagas know to wait or be rejected."
  wrong:
    - "A saga spans several services, each with its own DB, so no single DB transaction can wrap it. That is why sagas exist."
    - "An isolation level only works inside one local transaction. Between committed steps another saga still sees and overwrites."
    - "By the time it is noticed the state is already overwritten. Compensation undoes failed steps; it does not stop sagas colliding."
---

## Short answer

Each saga step **commits on its own**, so another saga can **see or overwrite half-done state**. Guard with a **semantic lock**, **versions**, or **TCC** when the resource **can be reserved** (money, stock, seats).

```mermaid
flowchart TD
  S["Saga step commits alone"] --> L["Intermediate state is visible"]
  L --> K["Countermeasures: semantic lock, version"]
  L --> T["TCC Try: reserve"]
  T -->|"all parties OK"| C["Confirm: really deduct"]
  T -->|"a party fails"| X["Cancel: release the hold"]
```

**3 points to say:**

1. Sagas have no isolation.
2. Semantic lock: a `*_PENDING` status with a timeout.
3. TCC: reserve, then confirm or cancel.

## 1. What countermeasures exist?

Like hanging an "under repair" sign on a door: others see it and wait instead of barging in.

- **Semantic lock**: the first step sets `order.status = APPROVAL_PENDING`; another saga seeing it waits or refuses. It needs a **timeout** so it can't stick forever.
- **Commutative update**: `balance = balance - 100` instead of overwriting a balance you read.
- **Version**: `UPDATE … WHERE version = ?`; on mismatch, reread.

Raising each DB's isolation level doesn't help: the half-done state sits **between** transactions.

## 2. How does TCC work?

```text
Try:     available -= 100, frozen += 100   // only if available >= 100
Confirm: frozen -= 100                     // really deduct
Cancel:  frozen -= 100, available += 100   // release the hold
```

Others **never see money "deducted then refunded"**, only the held part.

## 3. Which hard cases must TCC handle?

- **Cancel arrives but Try never ran** (Try timed out): record it and return success.
- **Try arrives after Cancel**: refuse it, or the resource stays held forever.
- Confirm and Cancel called repeatedly: they must be idempotent.

## Follow-up questions

- **When a saga instead of TCC?** Steps that can't reserve (calling a partner API), or when visible half-done state is acceptable.
- **Apply every countermeasure to every saga?** No: choose by business risk.
- **Trap:** "TCC is 2PC, so it's as slow as 2PC." TCC holds no DB locks across the network; it reserves at the business level.
