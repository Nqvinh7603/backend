---
title: "How many QPS is 1 million requests a day, and how much downtime does 99.99% allow?"
level: junior
access: free
order: 50
tags: [estimation, availability]
posts: [uoc-luong-back-of-the-envelope]
related: [littles-law-capacity-estimation, estimation-to-design-decisions, design-url-shortener]
---

## Short answer

A day has 86,400 ≈ 10⁵ seconds, so 1 million requests/day ≈ 12 QPS on average; peaks are usually 2–10× higher, so design for ~50 QPS. 99.99% ("four nines") allows about 52 minutes of downtime per year, roughly 4.3 minutes per month.

## Deep dive

Numbers worth memorising:

| Availability | Downtime/year | Downtime/month |
|---|---|---|
| 99% | 3.65 days | ~7.2 hours |
| 99.9% | 8.76 hours | ~43 minutes |
| 99.95% | 4.4 hours | ~22 minutes |
| 99.99% | 52.6 minutes | ~4.3 minutes |
| 99.999% | 5.3 minutes | ~26 seconds |

Quick conversion: X million/day ≈ 12·X QPS. 100 million DAU × 10 requests = 10⁹/day ≈ 12K QPS, peak ~25–50K. Storage: records × size × retention × replication factor (usually 3).

Latency orders of magnitude: RAM read ~100 ns, SSD random read ~100 µs, round trip within a datacenter ~0.5 ms, intercontinental ~150 ms. One application server typically handles a few thousand simple QPS; one Postgres a few thousand to tens of thousands of queries/s depending on the query; Redis ~100K ops/s per node.

Availability of components in series multiplies: three 99.9% components called sequentially give ~99.7%. Redundant components in parallel give 1 − (1 − 0.999)² = 99.9999% in theory, if failures are independent.

## Tips & follow-ups

- Round aggressively (10⁵ seconds/day) and say it's an order-of-magnitude estimate.
- Always separate average and peak; design for the peak.
- Follow-up: "A system depends on five 99.9% services; what is its availability?" About 99.5%.
- **Common misconception:** estimates must be precise. The goal is to know whether you need 1 server or 100, a cache or not, not a number accurate to the unit.
