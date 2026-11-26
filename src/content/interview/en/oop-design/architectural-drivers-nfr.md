---
title: "What are architectural drivers, and how do functional and non-functional requirements differ?"
level: mid
access: pro
order: 360
tags: [architecture, requirements, nfr]
posts: [kien-truc-phan-mem-thuc-dung-architectural-driver]
related: [architecture-tradeoffs-with-business, avoid-overengineering-ddd-clean]
---

## Short answer

Functional requirements describe *what* the system does (place orders, issue refunds); non-functional requirements (quality attributes) describe *how well* it does it (p99 < 300 ms, 99.9% availability, 2,000 RPS). Architectural drivers are the forces shaping the architecture, usually four groups: key functional requirements, quality attributes, constraints (budget, mandated tech, regulation), and business goals (time-to-market). Architecture is decided mostly by quality attributes and constraints, not features.

## Deep dive

### Quality attributes must be measurable
"The system must be fast" is useless. Write a scenario: *stimulus source → conditions → response → measure*. For example: "When 2,000 concurrent users open product pages at peak, p99 latency < 300 ms and errors < 0.1%."

### How much downtime does 99.9% allow?
| SLA | Per year | Per month (30 days) | Per day |
|---|---|---|---|
| 99% | 3.65 days | 7.2 hours | 14.4 min |
| 99.9% | 8.76 hours | 43.2 min | 1.44 min |
| 99.99% | 52.6 min | 4.3 min | 8.6 s |

Each extra nine usually raises cost significantly: multi-AZ, zero-downtime deploys, on-call. Remember that availability of serial dependencies multiplies: three 99.9% services called in sequence give about 99.7%.

### Trade-offs between quality attributes
Consistency vs availability (CAP under partition), latency vs durability (`acks=all`), security vs convenience, cost vs redundancy. Architecture is choosing priorities among them — so you must know which drivers matter most before picking technology.

## Tips & follow-ups

- In system design interviews, ask for NFRs before drawing: user count, read/write ratio, latency, consistency, budget.
- Distinguish SLI (what you measure), SLO (internal target) and SLA (contractual commitment with penalties).
- Senior angle: mention error budgets — while budget remains, ship fast; when it's spent, prioritize stability.
- **Common misconception:** "Non-functionals are extras for later." They decide the architecture; adding them later often means a rewrite.
