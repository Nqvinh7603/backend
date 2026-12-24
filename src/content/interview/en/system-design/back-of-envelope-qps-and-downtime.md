---
title: "How many QPS is 1 million requests a day, and how much downtime does 99.99% allow?"
level: junior
access: pro
order: 310
subtopic: estimation
tags: [estimation, availability]
posts: [uoc-luong-back-of-the-envelope]
related: [littles-law-capacity-estimation, estimation-to-design-decisions, design-url-shortener]
quiz:
  question: "A system gets 5 million requests per day. Roughly what is the average QPS?"
  options:
    - "About 5,000 QPS"
    - "About 500 QPS"
    - "About 60 QPS"
    - "About 5 QPS"
  answer: 2
  why: "A day is about 86,400 ≈ 10⁵ seconds, so 5 × 10⁶ / 10⁵ ≈ 50, about 58 QPS more precisely. Getting 500 or 5,000 means dividing by the wrong number of seconds per day."
  wrong:
    - "5,000 QPS is about 430 million requests a day, over 80 times the given figure."
    - "500 QPS is about 43 million requests a day, off by nearly an order of magnitude."
    - "5 QPS gives only about 430 thousand requests a day, more than 10 times too few."
---

## Short answer

A day has **86,400 ≈ 10⁵ seconds**, so **1 million requests/day ≈ 12 QPS** on average, peak ~50 QPS. **99.99%** allows about **52 minutes of downtime per year** (~4.3 minutes/month).

```mermaid
flowchart TD
  A["1 million requests/day"] -->|"÷ 10⁵ seconds"| B["≈ 12 QPS average"]
  B -->|"× 2–10 at peak"| C["~50 QPS to design for"]
  D["99.99% availability"] -->|"0.01% × 525,600 minutes"| E["≈ 52 minutes/year"]
```


**3 points to say:**

1. X million/day ≈ 12·X QPS.
2. Design for peak, 2–10× average.
3. Order of magnitude, not precision.

## 1. How do you turn requests/day into QPS?

Like estimating a market crowd: you don't count each person, you just need to know hundreds or tens of thousands.

```text
X million/day ≈ 12·X QPS
5 million/day ≈ 5 × 10⁶ / 10⁵ ≈ 50, more precisely ~58 QPS
```

**QPS** is requests per second. Always separate **average** and **peak**.

## 2. What downtime does each nine allow?

| Availability | Downtime/year | Downtime/month |
|---|---|---|
| 99% | 3.65 days | ~7.2 hours |
| 99.9% | 8.76 hours | ~43 minutes |
| 99.99% | 52.6 minutes | ~4.3 minutes |

## 3. How do components combine?

- **Series multiplies**: three 99.9% components ≈ 99.7%.
- **Parallel redundancy**: much better, if the copies fail **independently**.

## Follow-up questions

- **Depending on five 99.9% services?** About 99.5%.
- **Numbers worth knowing?** Redis ~100K ops/s per node; an app server a few thousand QPS.
- **Trap:** "Estimates must be precise." The goal is knowing whether you need 1 server or 100.
