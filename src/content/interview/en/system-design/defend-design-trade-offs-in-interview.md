---
title: "How do you convince an interviewer (or stakeholders) your design is good before writing any code?"
level: senior
access: pro
order: 150
subtopic: approach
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
---

## Short answer

**"Run the design on paper"** with estimated numbers and the read/write flows, **name its weaknesses** before you are asked, then state trade-offs as **"I chose X because Y, accepting Z; if W changes, I move to V"**.

```mermaid
flowchart TD
  A["Run the design on paper"] -->|"requirements, NFRs, numbers"| B["Walk read/write flows"]
  B --> C["Name weaknesses,<br/>failure modes"]
  C --> D["Chose X because Y,<br/>accepting Z"]
  D --> E["If W changes,<br/>move to V"]
```

**3 points to say:**

1. Walk every requirement and NFR **with numbers**, simulate the read/write flows, the **failure modes** and edge scenarios.
2. **Name the weaknesses** before you are asked; when challenged, ask for more constraints and show the **escape hatch** you prepared.
3. For non-technical stakeholders: **conclusion first**, reasons with numbers, then **cost and risk**.

## 1. How do you validate a design before coding?

- **Requirement tracing**: each functional requirement has an endpoint and data flow; each NFR has a mechanism (p99 < 100 ms → cache + one-round-trip read).
- **Check the numbers**: do QPS, storage and connection counts (via Little's Law) fit the resources?
- **Failure walk-through**: "cache node dies", "Kafka lags 10 minutes", "a region loses network": what does the system do, what's lost?
- **Edge scenarios**: two concurrent requests, a resent request, hot data (celebrities, flash sales).
- **Prototype/spike** the riskiest part; an **ADR** records the options you rejected.

## 2. What does a convincing trade-off sound like?

> "I chose fan-out on write for regular users because feed reads outnumber writes 100 to 1 and we need p99 < 100 ms. The cost is inbox memory and slow writes for big accounts, so accounts with > 10K followers switch to pull."

## 3. Presenting to non-technical stakeholders?

Use the **pyramid principle** (conclusion first, detail after):

> "I propose a queue for sending email. Why: checkout drops from 1.2 s to 300 ms, and no email is lost when the provider fails. Cost: 3 person-days and one more component to monitor."

## 4. What do you do when challenged?

- **Don't defend at all costs**: ask about the constraints.
- If the point is fair, **adjust and say why**.
- Always have **an exit path** if an assumption is wrong, e.g. a shard key that can be migrated gradually.

## Follow-up questions

- **What's the clearest senior signal?** Naming the weaknesses before you're asked.
- **An assumption turns out wrong midway?** Point to the exit path you prepared, rather than starting over.
- **Trap:** "More boxes on the diagram is more impressive." The simplest design that meets the NFRs is the good one.

::::deep[A sample failure walk-through]
For each component on the diagram ask three questions: what if it **dies outright**, what if it's **10 times slower**, what if it **returns wrong or stale data**? Example, Redis dies: reads hit the DB directly → you need request coalescing and load limiting. Kafka lags: notifications are late but orders still get created → acceptable, alert on lag. A region loses network: DNS failover, and how many seconds of data is the RPO. Each answer becomes one row in the risk table.
::::
