---
title: "What is a saga? Orchestration or choreography, and how does compensation differ from rollback?"
level: mid
access: pro
order: 420
subtopic: distributed-transactions
tags: [saga, distributed-transaction, compensation]
posts: [distributed-transaction-saga-2pc-outbox]
related: [saga-isolation-semantic-lock-tcc, kafka-dual-write-outbox, two-phase-commit-drawbacks]
quiz:
  question: "The shipping step fails after the payment step has already charged the customer. What is the compensation for the payment step?"
  options:
    - "Roll back the charge transaction, since it stays open until the saga ends"
    - "Delete the payment row from the DB as if it never happened"
    - "Nothing, the broker cancels the events already published"
    - "A new business transaction like `RefundPayment`, retryable and idempotent"
  answer: 3
  why: "Each saga step has already committed locally, so there is nothing to roll back; compensation is a new business action that offsets it. Deleting the row erases the trail while the money really was taken."
---

## Short answer

A **saga** splits a cross-service transaction into a **chain of local transactions**; when a step fails, **compensations** run for the steps already done. **Choreography** (services listen to each other's events) suits short flows; **orchestration** (Temporal, Camunda commanding each step) suits long flows with branches that need audit.

```mermaid
flowchart TD
  R["ReserveSeat"] --> P["ChargePayment: pivot"]
  P -->|"fails"| B["Compensate: Release seat"]
  P -->|"succeeds"| I["IssueTicket: retry until done"]
  I --> E["SendEmail: retry"]
```

**3 points to say:**

1. Saga = **chain of local transactions + compensations**; **choreography** for a few linear steps, **orchestration** for long flows with branches and timeouts.
2. **Compensation is not rollback**: it is a new business transaction (`RefundPayment`) that must be **retryable and idempotent**; some things can't be undone.
3. **Pivot transaction**: every step before the pivot must be **compensable**, every step after it **retryable** until it succeeds.

## 1. How do they compare?

| | Choreography | Orchestration |
|---|---|---|
| Overall flow | Scattered, hard to see | In one place |
| Coupling | Services know each other's events | Services know only the orchestrator |
| Debugging, audit | Hard, needs good tracing | Easy, with per-step history |
| Risk | Event loops, "who compensates?" | Orchestrator becomes a bottleneck, logic piles up |

An overly complex flow may signal **wrong service boundaries**.

## 2. How is compensation different from rollback?

- **Rollback**: erases as if it never happened, within one DB.
- **Compensation** (`RefundPayment` for `ChargePayment`): a **new business transaction** reversing the effect.
- It can fail → it must be **retryable and idempotent**.
- Some things **can't be compensated**: emails sent, goods delivered; others may already have seen the intermediate state.

## 3. What is a pivot transaction?

The go/no-go step: once it succeeds, the saga must run to the end.

- **Before the pivot**: every step must be **compensable**.
- **After the pivot**: every step must be **retryable** until it succeeds.

```text
ReserveSeat (comp: Release) → ChargePayment [pivot] → IssueTicket (retry) → SendEmail (retry)
```

Make the failure-prone step (payment) the pivot; push irreversible steps (partner calls, email) and value-adding steps (awarding points) after it.

## Follow-up questions

- **Sagas lack isolation; how do you prevent lost updates?** Semantic locks, commutative updates, versions.
- **Not losing messages between steps?** Each step sends commands/events via an **outbox**; each step is idempotent because messages will be resent.
- **Trap:** "Sagas give ACID like 2PC." Sagas give only ACD, no isolation; intermediate state is always visible.

::::deep[Persisting saga state]
The orchestrator can restart midway. Saga state (current step, each step's result, deadlines) must live in **a saga table or the workflow engine**, not just in memory, so it resumes at the right place after a restart. Steps that wait on the outside world (an IPN, a partner) need an explicit **timeout** that leads to compensation or hands off to a human.
::::

::::deep[How to write one saga step and its compensation correctly]
```java
@Transactional   // one local transaction: change state + write the outbox, no network calls here
public void onPaymentFailed(PaymentFailed e) {
    Saga saga = sagas.findById(e.sagaId()).orElseThrow();
    if (saga.isCompensating()) return;                 // duplicate event: ignore (idempotent)
    saga.startCompensation("payment failed: " + e.reason());
    outbox.save(new ReleaseSeat(saga.id(), saga.seatId()));   // the compensating command goes via the outbox
}

// In seat-service: the compensation must be idempotent too
@Transactional
public void handle(ReleaseSeat cmd) {
    if (processed.existsById(cmd.commandId())) return;
    seats.release(cmd.seatId());                      // seat not held or already released: no error
    processed.save(new Processed(cmd.commandId()));
}
```

Three things must hold: the state change and the outgoing command are **in the same transaction** (outbox), **every handler is idempotent** because brokers deliver at least once, and a compensation **must not fail permanently** (retry with backoff; past the limit, park it in a queue for a human).
::::
