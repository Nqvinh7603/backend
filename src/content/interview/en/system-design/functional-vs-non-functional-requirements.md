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

Functional requirements say what the system does, and they lead to the API and data model. Non-functional requirements (NFRs) say how well it does it; they drive the architecture and must be measurable.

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

## 1. Separating functional requirements from NFRs in a URL shortener

The brief has two lines: users can create a short link from a long URL, and redirects have a p99 under 100 ms at 10K QPS.

The first line is functional. From it you can already write `POST /links` and a `links` table. The second is an NFR, and it is the one that makes you consider a cache and read replicas. At a few requests per minute, one app and one DB would do, with exactly the same features.

## 2. Writing NFRs as numbers you can measure

"Must be fast" can't be load tested, because nobody knows what counts as passing. Write p95 under 200 ms at 500 RPS and the test run gives you an answer.

The same goes for "always up". Written as 99.95% per month, everyone knows a 30-day month allows at most 21.6 minutes of downtime.

## 3. A transfer API with no idempotency requirement

The money reaches the right wallet, the API returns 200 and every functional test is green. In production a client times out and resends, and the account is debited twice. The requirement nobody wrote down is idempotency: resending the same command must have the same result as sending it once.

## Follow-up questions

- **Which NFR matters most?** It depends on the system. Rank them and give reasons; an e-wallet, for example, puts correct balances first.
- **What if two NFRs conflict?** Say which one you give up, for example consistency or availability when the network splits.
- **Trap:** Leaving NFRs for later is expensive. Adding idempotency to a live API means changing the clients, the API and the tables.
