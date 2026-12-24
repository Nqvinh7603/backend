---
title: "What is the difference between functional and non-functional requirements?"
level: junior
access: free
order: 120
subtopic: approach
tags: [requirements, nfr]
posts: [phong-van-system-design-quy-trinh-va-yeu-cau, pet-project-thuc-hanh, kien-truc-phan-mem-thuc-dung-architectural-driver]
related: [prioritize-nfr-wallet-vs-social-network, system-design-interview-first-10-minutes, architecture-tradeoffs-with-business, avoid-overengineering-ddd-clean]
quiz:
  question: "Which of these is a non-functional requirement, written the right way?"
  options:
    - "p99 redirect under 100 ms at 10K QPS"
    - "Users can create a short link from a long URL"
    - "The system must be really fast and easy to scale"
    - "Users can transfer money between two wallets"
  answer: 0
  why: "An NFR says how well the system works and needs a measurable number. Really fast and easy to scale is an NFR but cannot be measured; creating links and transferring money are functional."
  wrong:
    - "This says what the system does, so it is a functional requirement."
    - "It is an NFR, but really fast and easy to scale carry no number, so you cannot test whether it is met."
    - "A transfer is a feature users perform, so it is functional. It says nothing about how well the system does it."
---

## Short answer

**Functional requirements** say what the system **does**; **non-functional requirements** (NFRs) say **how well**. Functional ones shape the **API and data model**, NFRs shape the **architecture**, and NFRs must be **measurable**.

```mermaid
flowchart TD
  R["Requirements"] --> F["Functional: what?"]
  R --> N["NFR: how well?"]
  F --> A["API, data model"]
  N --> K["Architecture: cache,<br/>replication, queue"]
  N -->|"must be measurable"| M["p99 under 50 ms,<br/>99.99%"]
```


**3 points to say:**

1. Functional: what it does.
2. NFR: how well, with a number.
3. NFRs added later usually mean rework.

## 1. How do the two differ?

Like buying a car: "seats 5 people" is a function, "0–100 km/h in 8 seconds" is a quality.

| | Functional | Non-functional |
|---|---|---|
| Question | What does it do? | How well? |
| Examples | Create short links, transfer money | p99 < 100 ms at 10K QPS |
| Shapes | API, data model | Cache, replication, queues |

## 2. Turning vague NFRs into measurable ones?

- "Must be fast" → "**p95 < 200 ms at 500 RPS**".
- "Always up" → "**99.95% per month**".

"Really fast and easy to scale" is an NFR but **not measurable**, so it can't be reviewed or load tested.

## 3. An example of a missing NFR

A transfer API always returns 200 but occasionally **debits twice**. The function is right, but the **idempotency** NFR is missing: a resend must give the same result.

## Follow-up questions

- **Which NFR matters most?** Rank and justify; don't list them as equals.
- **NFRs in conflict?** Say which one you sacrifice, e.g. consistency or availability.
- **Trap:** "NFRs are extras for later." Adding idempotency later usually means reworking the architecture.
