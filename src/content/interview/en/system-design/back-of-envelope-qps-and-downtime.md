---
title: "How many QPS is 1 million requests a day, and how much downtime does 99.99% allow?"
level: junior
access: free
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
---

## Short answer

A day has **86,400 ≈ 10⁵ seconds**, so **1 million requests/day ≈ 12 QPS** on average; take ~50 QPS for the peak. **99.99%** allows about **52 minutes of downtime per year** (~4.3 minutes/month).

```mermaid
flowchart TD
  A["1 million requests/day"] -->|"÷ 10⁵ seconds"| B["≈ 12 QPS average"]
  B -->|"× 2–10 at peak"| C["~50 QPS to design for"]
  D["99.99% availability"] -->|"0.01% × 525,600 minutes"| E["≈ 52 minutes/year"]
```

**3 points to say:**

1. **1 day ≈ 10⁵ seconds**: X million requests/day ≈ **12·X QPS**; design for a **peak 2–10× the average**.
2. **99.9% ≈ 43 minutes/month**, **99.99% ≈ 4.3 minutes/month** (~52 minutes/year).
3. In series availabilities **multiply**; in parallel subtract the chance both fail. The goal is the **order of magnitude**, not exact numbers.

## 1. How do you convert requests/day to QPS?

```text
X million/day ≈ 12·X QPS
100 million DAU × 10 requests = 10⁹/day ≈ 12K QPS, peak ~25–50K
storage = records × size × retention × replication (usually 3)
```

Always separate **average** from **peak**; design for the peak.

## 2. How much downtime does each nine allow?

| Availability | Downtime/year | Downtime/month |
|---|---|---|
| 99% | 3.65 days | ~7.2 hours |
| 99.9% | 8.76 hours | ~43 minutes |
| 99.95% | 4.4 hours | ~22 minutes |
| 99.99% | 52.6 minutes | ~4.3 minutes |
| 99.999% | 5.3 minutes | ~26 seconds |

## 3. Latency and capacity worth memorising

| Thing | Order of magnitude |
|---|---|
| RAM read | ~100 ns |
| SSD random read | ~100 µs |
| Round trip within a datacenter | ~0.5 ms |
| Intercontinental | ~150 ms |
| App server, simple requests | a few thousand QPS |
| PostgreSQL | a few thousand to tens of thousands of queries/s |
| Redis | ~100K ops/s per node |

## 4. How does availability combine across components?

- **In series, multiply**: three 99.9% components ≈ 99.7%.
- **Redundant in parallel**: 1 − (1 − 0.999)² = 99.9999% in theory, if failures are independent.

## Follow-up questions

- **Depending on five 99.9% services, what's the total?** ~99.5%.
- **Is aggressive rounding okay?** Yes, as long as you say it's an **order-of-magnitude** estimate.
- **Trap:** "Estimates must be precise." The goal is knowing whether you need 1 server or 100, whether you need a cache, not a number to the last digit.

::::deep[Why "if failures are independent" matters]
The parallel formula holds only if the two copies fail independently. In practice they often fail together: same AZ, same bad deploy, same config, same dependency. Real redundancy needs different AZs, staggered deploys (canary), and no shared dependency; otherwise two 99.9% copies may give you only ~99.9%.
::::
