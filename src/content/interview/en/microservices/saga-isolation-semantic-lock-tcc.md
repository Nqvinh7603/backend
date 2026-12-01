---
title: "Sagas lack isolation: how do you prevent lost updates, and when would you use TCC instead?"
level: senior
access: pro
order: 430
subtopic: distributed-transactions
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
---

## Short answer

Saga steps **commit individually**, so another saga can **read or overwrite intermediate state**. Counter it with **countermeasures** (semantic lock, commutative updates, versioning, reordering steps), or with **TCC** (Try–Confirm–Cancel) when the resource **can be reserved**, like money, stock or seats.

```mermaid
flowchart TD
  S["Saga steps commit separately"] --> L["Intermediate state is visible"]
  L --> K["Countermeasures: semantic lock, version"]
  L --> T["TCC Try: reserve"]
  T -->|"all parties OK"| C["Confirm: deduct for real"]
  T -->|"a party failed"| X["Cancel: release reservation"]
```

**3 points to say:**

1. Sagas **lack isolation**: each step commits on its own, so other sagas **see or overwrite intermediate state**.
2. Countermeasures: **semantic lock** (`*_PENDING` with a timeout), **commutative updates**, **versioning**, reordering steps.
3. **TCC** reserves, then Confirms or Cancels, so nobody sees "deducted then refunded"; it must handle **empty rollback, suspension, idempotency**.

## 1. What countermeasures exist?

- **Semantic lock**: the first step sets `order.status = APPROVAL_PENDING`; other steps that hit this state return an error for the client to retry. It needs a **timeout** so it can't stick forever.
- **Commutative update**: `balance = balance - 100` instead of overwriting a balance read earlier.
- **Version / optimistic lock**: `UPDATE … WHERE version = ?`, reread on mismatch.
- **Reread value**: read again before writing in a later step.
- **Reorder steps**: put steps that can fail before steps that expose data to the outside.

## 2. How does TCC work?

```text
Try:     frozen = frozen + 100        // reserve, not yet debited
Confirm: available -= 100, frozen -= 100
Cancel:  frozen -= 100
```

Others **never see money "debited then refunded"**, only the reserved amount.

## 3. Which hard cases must TCC handle?

- **Empty rollback**: Cancel arrives but Try never ran (Try timed out) → record it and **return success**.
- **Suspension**: Try arrives **after** Cancel → it must be **rejected**, or the resource stays reserved forever.
- **Idempotency**: Confirm/Cancel called repeatedly.

## 4. When do you choose a saga over TCC?

- The step **can't reserve** anything (a partner API call).
- Intermediate state being visible is acceptable.
- Services don't want to implement three APIs each.

## Follow-up questions

- **Who coordinates TCC?** A transaction coordinator (Seata TCC mode) or a hand-written orchestrator storing each branch's state.
- **Apply every countermeasure to every saga?** No: choose by business risk.
- **Trap:** "TCC is 2PC, so it's as slow as 2PC." TCC doesn't hold DB locks across the network; it reserves at the business level.

::::deep[TCC in real life: a timed seat hold]
Holding a seat for 20 minutes when the customer reaches checkout is the **Try**; a successful payment is the **Confirm**; the expiry job releasing the seat is the **Cancel**. The suspension case here: a successful IPN arrives after the job released the seat. So "cancelled" must be recorded durably, with a clear decision: the money is still recorded, then hold another seat or refund, never silently re-take the released seat.
::::
