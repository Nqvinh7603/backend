---
title: "How do you convince an interviewer (or stakeholders) your design is good before writing any code?"
level: senior
access: pro
order: 150
tags: [interview-process, trade-off, communication]
posts: [phan-tich-trade-off-nhu-senior, phong-van-system-design-quy-trinh-va-yeu-cau, giai-quyet-van-de-va-trade-off]
related: [trade-off-analysis-like-senior, system-design-interview-first-10-minutes, estimation-to-design-decisions]
---

## Short answer

Prove it by "running the design on paper": walk through each requirement and NFR with estimated numbers, simulate the read and write paths, then proactively name weaknesses and failure modes and how you handle them. When discussing trade-offs, use the pattern "I chose X because of requirement Y, accepting Z; if W changes I'd switch to V". For non-technical audiences, go top-down: conclusion first, reasons with numbers, then cost and risk.

## Deep dive

Ways to validate a design before coding:

- **Requirement tracing**: every functional requirement has an endpoint and data flow; every NFR has a mechanism (p99 < 100 ms → cache + one round trip).
- **Number check**: do QPS, storage and connection counts (Little's Law) fit the resources?
- **Failure walk-through**: "a cache node dies", "Kafka lags 10 minutes", "a region loses network": what does the system do, what is lost?
- **Edge scenarios**: concurrent requests, resent requests, hot data (celebrities, flash sales).
- **Prototype/spike** the riskiest part, and record rejected options in an ADR.

A convincing trade-off sentence:

> "I chose fan-out on write for regular users because feed reads outnumber writes 100:1 and we need p99 < 100 ms. The cost is inbox memory and slow writes for big accounts, so accounts with > 10K followers switch to pull."

For non-technical stakeholders (pyramid principle): "I propose a queue for sending emails. Why: order placement drops from 1.2 s to 300 ms, and no emails are lost when the provider fails. Cost: 3 days of work and one more component to monitor."

## Tips & follow-ups

- Name the weaknesses before you're asked; that is the clearest senior signal.
- When challenged, don't defend at all costs: ask for the constraint, adjust if it makes sense and say why.
- Always have an "exit route": how to change direction if an assumption is wrong (e.g. the shard key can be migrated gradually).
- **Common misconception:** more boxes look more impressive. The simplest design that meets the NFRs is the good design.
