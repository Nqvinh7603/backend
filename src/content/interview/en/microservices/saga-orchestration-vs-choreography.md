---
title: "What is a saga? Orchestration or choreography, and how does compensation differ from rollback?"
level: senior
access: pro
order: 170
tags: [saga, distributed-transaction, compensation]
posts: [distributed-transaction-saga-2pc-outbox]
related: [saga-isolation-semantic-lock-tcc, kafka-dual-write-outbox, two-phase-commit-drawbacks]
---

## Short answer

A **saga** splits a cross-service transaction into **a chain of local transactions**; if a step fails, **compensations** run for the steps already done. **Choreography**: services react to each other's events, fine for a few linear steps. **Orchestration**: an orchestrator (usually a workflow engine like Temporal or Camunda) commands each step, fine for many steps with branches, timeouts and audit needs. Compensation **is not rollback**.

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

## Summary

- Saga = local transactions + compensations.
- Choreography for short flows; orchestration for long, branching, auditable ones.
- Compensation is a new business step and must be idempotent.
- Compensable before the pivot, retryable after it.

## Follow-up questions

- **Sagas lack isolation; how do you prevent lost updates?** Semantic locks, commutative updates, versions.
- **Not losing messages between steps?** Each step sends commands/events via an **outbox**; each step is idempotent because messages will be resent.
- **Trap:** "Sagas give ACID like 2PC." Sagas give only ACD, no isolation; intermediate state is always visible.

::::deep[Persisting saga state]
The orchestrator can restart midway. Saga state (current step, each step's result, deadlines) must live in **a saga table or the workflow engine**, not just in memory, so it resumes at the right place after a restart. Steps that wait on the outside world (an IPN, a partner) need an explicit **timeout** that leads to compensation or hands off to a human.
::::
