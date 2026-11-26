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

A saga splits a cross-service transaction into a sequence of local transactions; when a step fails, compensations run for the steps already done. Choreography: services react to each other's events, good for a few linear steps. Orchestration: an orchestrator (often a workflow engine like Temporal or Camunda) commands each step, good for many steps, branches, timeouts and audit needs. Compensation isn't rollback: it's a new business transaction that reverses the effect, and others may already have seen the intermediate state.

## Deep dive

### Comparison

| | Choreography | Orchestration |
|---|---|---|
| Overall flow | Scattered, hard to see | In one place |
| Coupling | Services know each other's events | Services only know the orchestrator |
| Debugging, audit | Hard, needs good tracing | Easy, per-step history |
| Risks | Event cycles, "who compensates?" | Orchestrator becomes a bottleneck, logic piles up |

A very complex flow can be a sign the service boundaries are wrong.

### Compensation

Rollback erases a change inside one DB as if it never happened. A compensation (`RefundPayment` for `ChargePayment`) is a new step: it can fail, so it must be retryable and idempotent; some things can't be compensated (an email sent, goods delivered).

### Pivot transaction

The go/no-go step: once it succeeds, the saga must run to completion. Steps before the pivot must be **compensatable**; steps after it must be **retryable** until they succeed. Design consequences: make the most failure-prone step (payment) the pivot; push irreversible steps (partner calls, emails) and value-adding steps (awarding points) after it.

```text
ReserveSeat (comp: Release) -> ChargePayment [pivot] -> IssueTicket (retry) -> SendEmail (retry)
```

## Tips & follow-ups

- Follow-up: "Sagas lack isolation; how do you prevent lost updates?" → semantic locks, commutative updates, versions.
- Each step sends its command/event via an outbox so nothing is lost; each step is idempotent because it will be redelivered.
- Senior angle: persist saga state durably (a saga table or the engine) to resume after an orchestrator restart; add timeouts for steps waiting on externals.
- **Common misconception:** a saga gives ACID like 2PC. A saga gives ACD without isolation; intermediate state is always visible.
