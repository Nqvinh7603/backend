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

Each saga step commits on its own, so another saga can see or overwrite half-done state. Guard with a semantic lock or a version check; use TCC when the resource can be reserved.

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

## 1. An `APPROVAL_PENDING` status keeps other sagas off the order

Order 42 has just been created and the payment step is still running when the customer hits cancel. The cancel saga sets the order to `CANCELLED`, and seconds later the order saga overwrites it with `APPROVED`. The customer cancelled and still gets charged.

A semantic lock prevents this: the saga's first step sets `status = APPROVAL_PENDING`, and any other saga that sees it waits or refuses. That status needs a timeout, or the order stays stuck when the saga dies.

For balances, write `balance = balance - 100` instead of overwriting a value you read earlier. For other data, add `WHERE version = ?` and reread on a mismatch. Raising each DB's isolation level has no effect, because the sagas collide between transactions that have already committed.

## 2. TCC reserves first and deducts later

```text
Try:     available -= 100, frozen += 100   // only if available >= 100
Confirm: frozen -= 100                     // really deduct
Cancel:  frozen -= 100, available += 100   // release the hold
```

A saga deducts right away and refunds if a later step fails. With TCC the money is only held until every party agrees. Choose TCC for balances, stock and seats. For a step that can't reserve, such as a partner API call, use a saga.

## 3. Cancel can arrive before Try

Try times out, the coordinator sends Cancel, and Cancel gets there first. The service must record the Cancel and return success. When the late Try arrives it must be refused, or those 100 stay held forever. Confirm and Cancel may both be called again, so they must be idempotent.

## Follow-up questions

- **When is a saga enough?** When the business accepts half-done state being visible for a while.
- **Apply every countermeasure to every saga?** No, choose by business risk.
- **Trap:** TCC looks like 2PC but holds no DB locks across the network. It reserves through business data, and each step is a short transaction.
