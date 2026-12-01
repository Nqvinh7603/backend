---
title: "What is a trade-off, and how do you analyse trade-offs like a senior engineer?"
level: mid
access: pro
order: 140
subtopic: approach
tags: [trade-off, decision-making]
posts: [phan-tich-trade-off-nhu-senior, giai-quyet-van-de-va-trade-off]
related: [defend-design-trade-offs-in-interview, handling-technical-disagreement, blameless-postmortem-action-items]
quiz:
  question: "Two options both meet the requirements: one uses familiar PostgreSQL, the other combines 3 new technologies. How does a senior usually choose?"
  options:
    - "Pick the new tech, since it will surely scale better later"
    - "Pick the most feature-rich option to cover every case"
    - "Do not choose, just say each option has pros and cons"
    - "Pick the simplest good-enough option, with an ADR and review triggers"
  answer: 3
  why: "When both meet the requirements, the simpler one is cheaper to run and easier to reverse. Saying each has pros and cons without deciding dodges the decision; it is not trade-off analysis."
---

## Short answer

A **trade-off** is when improving one property worsens another: a cache cuts latency but raises the risk of stale data. A senior compares options **with numbers, in context**, picks the **simplest one that is good enough**, records why, and when possible **removes the conflict** instead of compromising.

```mermaid
flowchart TD
  G["Goals, constraints"] --> O["2–3 options"]
  O --> C["Compare on weighted<br/>criteria, numbers"]
  C --> P["Pick simplest<br/>good-enough option"]
  P --> A["Write ADR,<br/>revisit signals"]
```

**3 points to say:**

1. Always say **"in this context"**: compare 2–3 options on **weighted criteria**, including **reversibility**.
2. Pick the **simplest good-enough option** (boring technology), write an **ADR** and the signals for revisiting the decision.
3. When possible, **change the design so the conflict disappears**: CQRS to split write and read paths, functional core, imperative shell.

## 1. What kinds of trade-offs are there?

- **Dimensional**: one option, turning one knob moves another. Bigger batches raise throughput and latency; longer TTLs raise hit rate and staleness.
- **Alternative**: choosing between discrete options: Kafka or RabbitMQ, SQL or NoSQL, monolith or microservices. Compare with **a weighted criteria table**.

## 2. A compact analysis process?

1. Define **goals and constraints**.
2. List **2–3 options**.
3. Compare on criteria: correctness, latency, operating cost, team familiarity, **reversibility**.
4. Choose and write an **ADR**.
5. Define **signals for revisiting** the decision.

## 3. Removing the conflict instead of compromising?

| Conflict | How to remove it |
|---|---|
| Fast writes and fast reads | Separate the write and read paths: CQRS, outbox + read model |
| Easy-to-test logic that still does I/O | **Functional core, imperative shell**: a pure core with no I/O, an outer shell for DB and network |

TRIZ calls this moving towards **"ideality"**: maximum benefit, minimum cost and harm.

## 4. What is "boring technology"?

- Choose familiar technology (Postgres, Redis, Kafka) because **its risks are known**, it's documented, and people can run it.
- Each new technology costs an **"innovation token"**: spend them only where they create a real advantage.

## Follow-up questions

- **Tell me about a trade-off you resolved?** Prepare a real example with before/after numbers.
- **What's the senior signal?** Stating the cost of reversing the decision and what would change your mind.
- **Trap:** "Listing pros and cons is trade-off analysis." It must tie to specific requirements and conclude what you chose and what you gave up.

::::deep[Functional core, imperative shell in a Spring service]
The core is pure functions that take data and return decisions: `TransferDecision decide(Account from, Account to, Money amount)` returns "allowed" or "insufficient funds", calling no DB or network. The shell is a `@Transactional` service that loads accounts, calls the core, saves the result, publishes events. The core is covered by very fast unit tests for every edge case; the shell needs only a few integration tests. The "easy to test" vs "does I/O" conflict disappears because the two live in different places.
::::
