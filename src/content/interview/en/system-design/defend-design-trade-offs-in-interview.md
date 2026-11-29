---
title: "How do you convince an interviewer (or stakeholders) your design is good before writing any code?"
level: senior
access: pro
order: 150
subtopic: approach
tags: [interview-process, trade-off, communication]
posts: [phan-tich-trade-off-nhu-senior, phong-van-system-design-quy-trinh-va-yeu-cau, giai-quyet-van-de-va-trade-off]
related: [trade-off-analysis-like-senior, system-design-interview-first-10-minutes, estimation-to-design-decisions]
---

## Short answer

**"Run the design on paper"**: walk through each requirement and NFR with estimates, simulate the read/write flows, then **name the weaknesses yourself**, with failure modes and how they're handled. State trade-offs as **"I chose X because of Y, accepting Z; if W changes, switch to V"**. For non-technical people: conclusion first, reasons with numbers, then cost and risk.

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

## Summary

- Run the design on paper: requirements, numbers, failures, edge cases.
- Trade-offs: X because of Y, accepting Z, switch to V if W changes.
- Name the weaknesses before you're asked.
- For non-technical audiences: conclusion → reasons with numbers → cost, risk.

## Follow-up questions

- **What's the clearest senior signal?** Naming the weaknesses before you're asked.
- **An assumption turns out wrong midway?** Point to the exit path you prepared, rather than starting over.
- **Trap:** "More boxes on the diagram is more impressive." The simplest design that meets the NFRs is the good one.

::::deep[A sample failure walk-through]
For each component on the diagram ask three questions: what if it **dies outright**, what if it's **10 times slower**, what if it **returns wrong or stale data**? Example, Redis dies: reads hit the DB directly → you need request coalescing and load limiting. Kafka lags: notifications are late but orders still get created → acceptable, alert on lag. A region loses network: DNS failover, and how many seconds of data is the RPO. Each answer becomes one row in the risk table.
::::
