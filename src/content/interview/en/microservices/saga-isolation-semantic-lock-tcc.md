---
title: "Sagas lack isolation: how do you prevent lost updates, and when would you use TCC instead?"
level: senior
access: pro
order: 180
tags: [saga, tcc, isolation, concurrency]
posts: [distributed-transaction-saga-2pc-outbox]
related: [saga-orchestration-vs-choreography, two-phase-commit-drawbacks, idempotency-key-external-call-timeout]
---

## Short answer

Because each saga step commits on its own, another saga can read or overwrite the intermediate state. Countermeasures: semantic locks (set a `*_PENDING` state; others fail fast or wait), commutative updates, version checks, reordering steps. TCC (Try–Confirm–Cancel) fits when the resource can be reserved (money, stock, seats) and you don't want anyone to see a "debited then refunded" state.

## Deep dive

### Saga countermeasures

- **Semantic lock**: the first step sets `order.status = APPROVAL_PENDING`; other operations seeing it return an error so the client retries. Needs a timeout so nothing is stuck forever.
- **Commutative update**: `balance = balance - 100` instead of overwriting a previously read balance.
- **Version / optimistic lock**: `UPDATE … WHERE version = ?`, reread on mismatch.
- **Reread value**: re-read before writing in a later step.
- **Reorder steps** to reduce dirty reads: put steps that can fail before steps that expose data externally.

### TCC

```text
Try:     reserve (frozen = frozen + 100), nothing actually debited
Confirm: available -= 100, frozen -= 100
Cancel:  frozen -= 100
```

Others never see "debited then refunded", only a held amount. In exchange every service writes three APIs and must handle:
- **Empty rollback**: Cancel arrives though Try never ran (Try timed out) → record it and return success.
- **Suspension**: Try arrives after Cancel → must be rejected, or the resource stays held forever.
- **Idempotency**: Confirm/Cancel get called repeatedly.

A saga is easier when a step can't reserve anything (a partner API call) or when visible intermediate state is acceptable.

## Tips & follow-ups

- Follow-up: "Who coordinates TCC?" → a transaction coordinator (Seata TCC mode) or a hand-written orchestrator that persists each branch's state.
- Senior angle: choose countermeasures by business risk; don't apply all of them to every saga.
- Real-world link: a time-limited seat hold is a Try, a successful payment is a Confirm, the expiry job is a Cancel.
- **Common misconception:** TCC is 2PC and therefore as slow. TCC doesn't hold DB locks across the network; it reserves at the business level.
