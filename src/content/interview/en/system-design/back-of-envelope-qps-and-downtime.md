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

A day has 86,400 seconds, call it 10⁵, so 1 million requests/day is about 12 QPS on average, and about 50 QPS at peak. 99.99% availability allows about 52 minutes of downtime a year, or 4.3 minutes a month.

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

## 1. From requests per day to average and peak QPS

Divide 1,000,000 by 86,400 seconds and you get 11.6, rounded to 12 QPS (requests per second). Remember that figure and scale it:

```text
X million/day ≈ 12·X QPS
5 million/day ≈ 5 × 10⁶ / 10⁵ ≈ 50, more precisely ~58 QPS
```

That is the average over a whole day, including the middle of the night when few people are online. Peak hours usually run 2–10 times higher, so for 1 million requests/day we design for about 50 QPS and say out loud that we multiplied by 4.

## 2. Availability to downtime conversion table

| Availability | Downtime/year | Downtime/month |
|---|---|---|
| 99% | 3.65 days | ~7.2 hours |
| 99.9% | 8.76 hours | ~43 minutes |
| 99.99% | 52.6 minutes | ~4.3 minutes |

Each extra nine cuts the allowed downtime by 10. With 4.3 minutes a month, waiting for someone on call to read an alert and fix things by hand is usually too slow, so the system has to fail over on its own.

## 3. Availability multiplies across components in series

If a request goes through a load balancer, an app and a database at 99.9% each, the chain is at 0.999³ ≈ 99.7%. Two copies in parallel at 99% each are only down when both fail: 1 − 0.01² = 99.99%. That second figure holds only if the copies fail independently; put them in one rack and a power cut takes out both.

## Follow-up questions

- **What if you depend on five 99.9% services?** About 99.5%, since 0.999⁵ ≈ 0.995.
- **Which numbers are worth knowing?** Redis does about 100,000 commands/s per node, an app server a few thousand QPS.
- **Trap:** Spending five minutes to reach exactly 57.87 QPS does nothing for the design. The interviewer wants to know whether you need 1 server or 100.
