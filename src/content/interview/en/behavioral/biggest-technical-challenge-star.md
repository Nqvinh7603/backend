---
title: "What was the biggest technical challenge in your project, and how did you solve it?"
level: mid
access: pro
order: 250
subtopic: project-stories
tags: [star, behavioral, problem-solving]
posts: [idempotency-kafka-va-ipn-thanh-toan, giai-quyet-van-de-va-trade-off]
related: [memorable-bug-debugging-story, kafka-dual-write-outbox, idempotency-key-rest-api]
quiz:
  question: "Telling your biggest technical challenge, what belongs in the Result?"
  options:
    - "A before/after number and how you verified it"
    - "The team's feeling that the system got better"
    - "The list of new libraries added to the project"
    - "The overtime hours you put in to finish"
  answer: 0
  why: "A Result with a number shows the problem was really solved and that you know how to measure. Feelings, libraries or overtime don't prove the problem is gone."
  wrong:
    - "A feeling cannot be verified. The interviewer will ask how much better, and you have no number to give."
    - "Libraries are the means and belong in Action. They do not say whether the problem was solved."
    - "Overtime measures effort, not outcome. It also hints at weak estimating or planning."
---

## Short answer

Pick a problem **with real consequences** (lost money, outage, slowness) and tell it with **STAR**. The Action names the **options you weighed**; the Result has a **before/after number** and how you verified it.

```mermaid
flowchart TD
  S["Situation: impact with a number"] --> T["Task: your job"]
  T --> A["Action: options, why this one"]
  A --> R["Result: before/after, a test guards it"]
```

**3 points to say:**

1. A problem with consequences, not just "hard to code".
2. An option you rejected, and why.
3. A measured result, with a test that keeps it.

## 1. Which story to pick

- Hard because of **correctness**, load or concurrency, not "my first time with Kafka".
- You **led** the solution.
- It fits in 2 minutes and ends with a lesson.

## 2. Sample answer with MiniWallet

- **S**: the payment gateway sends IPNs several times, sometimes while the wallet is failing; a test showed one top-up credited twice.
- **T**: I had to make every top-up credit exactly once.
- **A**: I considered locking on the transaction id, then chose a processed-IPN table with a unique constraint, crediting in the same transaction. After the credit, an outbox row lets Kafka publish the event.
- **R**: tests with duplicate, late IPNs and a failing wallet all pass; each top-up credits exactly once.

## Follow-up questions

- **Why not a Redis lock?** A lock can expire midway and still duplicate; the unique constraint lives in the same transaction as the balance.
- **What if Kafka delivers an event twice?** The consumer is idempotent too, storing processed event ids.
- **Trap:** telling something hard for you personally (learning Docker) instead of a problem with consequences for the system.
