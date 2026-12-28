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

Pick a problem with real consequences, such as lost money, an outage or slowness. Tell it with STAR, including an option you rejected and a result you verified.

```mermaid
flowchart TD
  S["Situation: impact with a number"] --> T["Task: your job"]
  T --> A["Action: options, why this one"]
  A --> R["Result: before/after, a test guards it"]
```

**3 points to say:**

1. A problem that hurt the system or its users.
2. An option you rejected, and why.
3. A measured result, with a test that keeps it.

## 1. Choose a problem with clear consequences

The payment gateway resends an IPN, MiniWallet processes it again, and the wallet receives double the top-up. Anyone can see why that had to be fixed. "My first time with Kafka" was only hard for you.

Take a story where you led the solution and can tell it in 2 minutes.

## 2. A sample answer using STAR

This is a sample, so replace it with work you really did:

> "The payment gateway sends IPNs several times, sometimes while the wallet is failing. A test showed one top-up credited twice. I had to make every top-up credit exactly once.
>
> I considered a Redis lock on the transaction id, but a lock can expire midway. I chose a processed-IPN table with a unique constraint. The credit and an outbox row go in the same transaction, and Kafka publishes the event from the outbox.
>
> After that, the tests for duplicate IPNs, late IPNs and a failing wallet all passed, and two credits became one. I learned to block duplicates in the same DB that holds the balance."

## 3. Use test results when you have no production numbers

For a personal project, use what the tests give you, such as the number of credits before and after, and explain how the test sets up the situation. Don't make up a percentage; one question about how you measured it will expose you.

## Follow-up questions

- **Why not a Redis lock?** A lock can expire midway and still duplicate; the unique constraint lives in the same transaction as the balance.
- **What if Kafka delivers an event twice?** The consumer is idempotent too, storing processed event ids.
- **Trap:** Telling them how hard it was to learn Docker. They hear that you work hard, but not that you solved a problem the system had.
