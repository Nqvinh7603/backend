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

A saga splits cross-service work into a chain of local transactions; when a step fails, compensating steps offset the earlier ones. Use choreography for short flows and orchestration for long ones with branches.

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

## 1. How do choreography and orchestration differ?

Booking a ticket means holding a seat, charging, issuing the ticket and sending an email. Each step lives in its own service and commits in its own DB.

With choreography, the payment service hears "seat reserved", runs, and publishes an event for the next service. That is neat for two or three steps. With more, finding where an order got stuck means following traces.

With orchestration, an orchestrator (Temporal, Camunda) commands each step and keeps the history. It is one more component to run, but debugging and auditing get easy. Pick it when the flow is long or branches.

## 2. Compensation is a new business transaction

Take a shop flow: charge, then create the shipment. The shipment is rejected for good, but the charge committed earlier, so it can no longer be rolled back. You run a new business transaction, `RefundPayment`.

Don't delete the payment row: the money really was taken and accounting needs the trail. The refund can fail halfway too, so it must be retryable and idempotent.

## 3. Pivot: compensate before it, retry after it

In the diagram `ChargePayment` is the pivot, the step that decides whether the saga goes on or stops. Steps before it, such as holding the seat, need a way to be compensated. Once it succeeds, issuing the ticket and sending the email just retry until done. In the shop flow above, the pivot is creating the shipment.

## Follow-up questions

- **How do you avoid losing messages between steps?** Send them through an outbox, and make the receiver idempotent because a message can arrive twice.
- **What if choreography gets tangled?** Review the service boundaries, or move to an orchestrator.
- **Trap:** A saga has no isolation the way ACID does. Between two steps, others can read an order whose seat is held but not paid for.
