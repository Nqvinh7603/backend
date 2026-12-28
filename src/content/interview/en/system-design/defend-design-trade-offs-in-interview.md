---
status: hidden
title: "How do you convince an interviewer (or stakeholders) your design is good before writing any code?"
level: senior
access: pro
order: 150
subtopic: approach
tier: extended
tags: [interview-process, trade-off, communication]
posts: [phan-tich-trade-off-nhu-senior, phong-van-system-design-quy-trinh-va-yeu-cau, giai-quyet-van-de-va-trade-off]
related: [trade-off-analysis-like-senior, system-design-interview-first-10-minutes, estimation-to-design-decisions]
quiz:
  question: "You know your cache design will serve data a few seconds stale. What is the most convincing way to present it to the interviewer?"
  options:
    - "Do not mention it, only answer if the interviewer asks"
    - "Insist the design has no significant weaknesses"
    - "Raise it first: chosen for latency, stale data accepted"
    - "Swap the cache for a newer technology to avoid the question"
  answer: 2
  why: "Naming the weakness yourself as choose X because Y, accept Z, switch to V if W shows you weighed it. Hiding it and then getting caught looks like you never thought of it."
  wrong:
    - "Bringing it up only when asked looks like you had not thought of it, which costs far more than raising it yourself."
    - "Every design has trade-offs. Claiming no weakness signals that you have not analysed it."
    - "A newer technology has its own trade-offs, and you will be asked why you switched. Dodging the question convinces no one."
---

## Short answer

Dry-run the design on paper with numbers and failure cases, name its weaknesses before you're asked, and state trade-offs as "I chose X because Y, accepting Z".

```mermaid
flowchart TD
  A["Run the design on paper"] -->|"requirements, NFRs, numbers"| B["Walk read/write flows"]
  B --> C["Name weaknesses,<br/>failure modes"]
  C --> D["Chose X because Y,<br/>accepting Z"]
  D --> E["If W changes,<br/>move to V"]
```

**3 points to say:**

1. Dry-run the design with numbers and failures.
2. Name weaknesses first.
3. When challenged: ask for the constraint, name the alternative.

## 1. Check the design against NFRs, numbers and failures

The whiteboard shows an API, Redis and PostgreSQL, and the requirement says p99 < 100 ms. Point at Redis and say it is there to meet that number. Do the same for each NFR: one with no component behind it means the design has a gap.

Next, compare QPS, storage and connection counts with what each component can take. Then say what users see when Redis is down, Kafka is 10 minutes behind or a region is offline.

## 2. A good trade-off states the reason, the cost and the alternative

> "I chose a cache because reads outnumber writes 100 to 1 and we need p99 < 100 ms. In exchange data can be a few seconds stale; if the business can't accept that, that flow reads the DB directly."

If you hide the stale data and the interviewer finds it, you look as if you never considered it.

## 3. Give stakeholders the conclusion before the details

Non-specialists need to know what you propose, what it gains and what it costs. For example: "I propose a queue for sending email. Checkout drops from 1.2 s to 300 ms. It takes 3 days of work, and emails may arrive a little later."

## Follow-up questions

- **What if the interviewer disagrees with your choice?** Ask which constraint they have in mind, then re-examine the choice under it.
- **What if an assumption turns out wrong?** Move to the alternative you named in the trade-off and change only the affected part.
- **Trap:** Add Kafka or microservices to make the diagram look bigger and you have to explain why each box is needed. Pick the simplest design that meets the NFRs.
