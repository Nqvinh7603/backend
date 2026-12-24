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
  question: "The pivot step, creating the shipment, is rejected for good after the payment step (before the pivot) already charged the customer. What is the compensation for the payment step?"
  options:
    - "Roll back the charge transaction, since it stays open until the saga ends"
    - "Delete the payment row from the DB as if it never happened"
    - "Nothing, the broker cancels the events already published"
    - "A new business transaction like `RefundPayment`, retryable and idempotent"
  answer: 3
  why: "Each saga step has already committed locally, so there is nothing to roll back; compensation is a new business action that offsets it. Deleting the row erases the trail while the money really was taken."
  wrong:
    - "The payment step committed locally long ago; no transaction is left open to roll back."
    - "The money was really taken; deleting the row erases the audit trail and returns nothing to the customer."
    - "A broker only delivers messages and knows no business logic. Events already published and handled cannot be recalled."
---

## Short answer

A **saga** splits a cross-service transaction into a **chain of local transactions**; when a step fails, **compensating steps** run. **Choreography** fits short flows; **orchestration** fits long flows with branches and audit needs.

```mermaid
flowchart TD
  R["ReserveSeat"] --> P["ChargePayment: pivot"]
  P -->|"fails"| B["Compensate: release seat"]
  P -->|"succeeds"| I["IssueTicket: retry until done"]
  I --> E["SendEmail: retry"]
```

**3 points to say:**

1. Compensation is new business logic, not rollback.
2. Before the pivot compensate; after it, retry.
3. Long flows use an orchestrator.

## 1. How do the two styles compare?

Choreography is a dance group moving to the music on its own; orchestration is an orchestra where the conductor cues each player.

| | Choreography | Orchestration |
|---|---|---|
| How it runs | services listen to each other's events | an orchestrator (Temporal, Camunda) issues commands |
| Overall flow | scattered, hard to see | in one place |
| Debug, audit | hard, needs tracing | easy, step history |

## 2. How is compensation different from rollback?

- The payment step **has committed**; there is nothing left to roll back.
- Compensation is a **new business transaction**, e.g. `RefundPayment` for `ChargePayment`.
- It can fail, so it must be **retryable and idempotent**. Deleting the payment row erases the trail while the money was really taken.

## 3. What is the pivot transaction?

The go/no-go step: once it succeeds, the saga must run to the end.

- **Before the pivot**: every step must be compensatable.
- **After the pivot**: every step must retry until it succeeds.

## Follow-up questions

- **How do you avoid losing messages between steps?** Each step sends commands or events via an **outbox**, and is idempotent because it will be resent.
- **Choreography turned into a spider web?** That may signal wrong service boundaries, or time to move to an orchestrator.
- **Trap:** "A saga gives ACID like 2PC." A saga has no isolation; half-done state is always visible.
