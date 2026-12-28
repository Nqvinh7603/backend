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

Give three numbers with their sources: active users, peak RPS and data size. If there are no users yet, say so and give load-test numbers.

| What | Where it comes from |
| --- | --- |
| Active users | Analytics, the login table |
| Peak RPS, p99 | Prometheus, gateway logs |
| Data | DB size, row count of the biggest table |

**3 points to say:**

1. Peak RPS, together with p99.
2. The source of each number.
3. The bottleneck you saw while measuring.

## 1. Peak RPS is far from the daily average

A million requests a day spread over 86,400 seconds is about 12 RPS. If 20% of them arrive in one lunchtime hour, that hour has to carry about 56 RPS. Give the second number, along with that hour's p99.

For users, give the active count, because registered accounts that nobody uses create no load.

## 2. Data size and how fast it grows

Say how many rows the biggest table has, how much space it takes and how much it gains each month. In PostgreSQL one query gives you the size, indexes included:

```sql
SELECT pg_size_pretty(pg_total_relation_size('orders'));
```

## 3. Answering when a pet project has no users

Say only what you have run yourself, for example:

"MiniWallet is a pet project, so it has no real users yet. The acceptance tests run 40 concurrent transfers with no balance drift, and 20 requests with the same Idempotency-Key move money once. I ran k6 on my laptop, then looked at RPS and p99 in Prometheus, taken from the app's Micrometer metrics. The bottleneck I saw was the row lock on a hot wallet."

Add that a laptop doesn't represent a real server.

## Follow-up questions

- **What overloads first at 10 times the traffic?** Name the bottleneck you measured, such as the DB connection pool.
- **How much data will there be in a year?** Rows per day × row size × 365. At 50,000 rows of 200 bytes a day, that is about 3.65 GB before indexes.
- **Trap:** Claiming "millions of users" for a pet project. The next question is "how did you measure that?", and without an answer they stop trusting what you said earlier.
