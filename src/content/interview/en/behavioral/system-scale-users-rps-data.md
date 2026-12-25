---
title: "How big is your system (users, RPS, data), and how do you measure it?"
level: mid
access: pro
order: 270
subtopic: project-stories
tier: extended
tags: [scale, metrics, behavioral]
posts: [spring-boot-actuator-va-giam-sat-production, uoc-luong-back-of-the-envelope]
related: [back-of-envelope-qps-and-downtime, p99-latency-vs-average, micrometer-metrics-cardinality-alerting]
quiz:
  question: "Your pet project has no real users and you're asked how big the system is. How do you answer?"
  options:
    - "Estimate millions of users so it sounds big"
    - "Say there are no numbers, so you can't answer"
    - "Say honestly there are no users yet; give load-test numbers and their source"
    - "Borrow numbers from a big company in the same industry"
  answer: 2
  why: "The interviewer grades honesty and whether you know how to measure. Made-up numbers fall apart when asked for the source; load-test numbers with a method can be defended."
  wrong:
    - "A made-up number falls apart when asked how it was measured, and drags down trust in your other answers."
    - "No real users still leaves things to measure: a load test gives RPS and latency. No answer shows you never measured."
    - "Those numbers belong to another system; they say nothing about yours and you cannot defend them when asked."
---

## Short answer

Give **three numbers**: users, **peak RPS**, **data size**, each with its **source**. If the system is small, **say so** and give numbers from a **load test**.

| What | Where it comes from |
| --- | --- |
| Active users | Analytics, the login table |
| Peak RPS, p99 | Prometheus, gateway logs |
| Data | DB size, row count of the biggest table |

**3 points to say:**

1. Peak numbers, not just averages.
2. A source for every number.
3. Small? Say so, with load-test numbers.

## 1. Which numbers, measured where

- **Peak RPS** matters more than the daily average; pair it with **p99 latency**.
- **Data**: rows in the biggest table and growth per month.
- Tie each number to a source: "Grafana last week", "`pg_total_relation_size`".

## 2. Sample answer with MiniWallet

"MiniWallet is a pet project, so it has no real users yet. I measure in two places. First, the acceptance tests: 40 concurrent transfers with no balance drift, and 20 requests with one Idempotency-Key move money once. Second, Micrometer metrics on `/actuator/prometheus`: I ran k6 on my laptop and read RPS and p99 there. The bottleneck I saw was a hot wallet row lock."

## 3. Common mistakes

- Making up big numbers, then failing to name the source.
- Quoting the daily average RPS and skipping the peak.
- Confusing registered users with active users.

## Follow-up questions

- **What breaks first at 10× load?** Name the bottleneck you measured, e.g. the DB connection pool or a hot row lock.
- **How much data in a year?** Quick estimate: rows per day × row size × 365.
- **Trap:** quoting "millions of users" for a pet project; one question about the source exposes it.
