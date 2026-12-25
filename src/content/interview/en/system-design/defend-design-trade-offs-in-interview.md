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

Make the design **"run on paper"** with numbers, **name its weaknesses** before you're asked, and state trade-offs as **"I chose X because Y, accepting Z"**.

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
3. When challenged: ask constraints, show the exit path.

## 1. How do you validate a design before code?

Like an architect presenting plans: nothing is built yet, but they must show loads, fire exits, weak spots.

- **Trace requirements**: each NFR has a mechanism (p99 < 100 ms → cache).
- **Check the numbers**: QPS, storage, connections fit the resources.
- **Walk through failures**: Redis down, Kafka 10 minutes behind, a region offline.

## 2. What does a convincing trade-off sound like?

> "I chose a cache because reads outnumber writes 100 to 1 and we need p99 < 100 ms. In exchange data can be a few seconds stale; if the business can't accept that, that flow reads the DB directly."

Hiding a weakness and getting caught costs far more.

## 3. Presenting to non-specialists?

**Conclusion first**, reasons with numbers, then **cost and risk**: "Propose a queue for email; checkout drops from 1.2 s to 300 ms; costs 3 days of work."

## Follow-up questions

- **The clearest senior signal?** Naming weaknesses before being asked.
- **An assumption turns out wrong?** Show the prepared exit path; don't start over.
- **Trap:** "More boxes look more impressive." The simplest design that meets the NFRs is the good one.
