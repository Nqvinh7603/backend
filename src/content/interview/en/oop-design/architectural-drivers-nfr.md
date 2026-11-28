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

A **functional requirement** describes **what** the system does (place orders, issue refunds); a **non-functional requirement** (NFR, quality attribute) describes **how well** it does it (p99 < 300 ms, 99.9% availability, 2,000 RPS). **Architectural drivers** are the factors that shape the architecture, in four groups. Architecture is decided mostly by **quality attributes and constraints**, not by features.

## 1. What are the four groups of drivers?

- **Key functional requirements**: the core flows (payments, bookings).
- **Quality attributes**: performance, availability, security, scalability.
- **Constraints**: budget, mandated technology, regulations.
- **Business goals**: time-to-market, operating cost.

## 2. How do you write a measurable quality attribute?

"The system must be fast" is useless. Write it as a scenario: **stimulus source → condition → response → measure**.

> When 2,000 concurrent users open the product page at peak time, p99 latency < 300 ms and errors < 0.1%.

## 3. How much downtime does 99.9% allow?

| SLA | Per year | Per month (30 days) | Per day |
|---|---|---|---|
| 99% | 3.65 days | 7.2 hours | 14.4 minutes |
| 99.9% | 8.76 hours | 43.2 minutes | 1.44 minutes |
| 99.99% | 52.6 minutes | 4.3 minutes | 8.6 seconds |

- **Each extra nine** usually costs a lot more: multi-AZ, zero-downtime deploys, on-call.
- **Serial chains multiply**: three 99.9% services called in sequence give only about 99.7%.

## 4. How do quality attributes trade off?

- **Consistency vs availability** (CAP under a partition).
- **Latency vs durability** (`acks=all`).
- **Security vs usability**.
- **Cost vs redundancy**.

Architecture means choosing priorities among them, so you must know which driver matters most **before choosing technology**.

## Summary

- Functional = what; NFR = how well.
- Drivers: key features, quality attributes, constraints, business goals.
- Write NFRs as scenarios with numbers.
- Each nine of availability costs more; serial chains multiply.

## Follow-up questions

- **What comes first in a system design interview?** Ask about NFRs before drawing: users, read/write ratio, latency, consistency, budget.
- **SLI vs SLO vs SLA?** The SLI is what you measure, the SLO the internal target, the SLA the contractual commitment with penalties.
- **What is an error budget?** While budget remains you can deploy fast; when it's spent, stability comes first.
- **Trap:** "Non-functional requirements can come later." They decide the architecture; adding them later usually means a rewrite.
