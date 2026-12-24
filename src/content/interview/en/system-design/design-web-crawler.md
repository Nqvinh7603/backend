---
status: hidden
title: "Design a web crawler that fetches 1 billion pages a month: the frontier, politeness per site and deduplication?"
level: senior
access: pro
order: 650
subtopic: deep-designs
tags: [web-crawler, frontier, politeness, dedup, bloom-filter]
related: [cache-penetration-bloom-filter, back-of-envelope-qps-and-downtime, design-delayed-job-scheduler]
quiz:
  question: "A crawler has 500 workers. The URL queue holds 2 million pages from one domain. What is the biggest risk?"
  options:
    - "The queue runs out of memory because URLs are long"
    - "Pages with duplicate content get stored twice"
    - "DNS gets slow because it is one domain"
    - "500 workers hammer one site: IP bans, maybe taking the site down"
  answer: 3
  why: "Without per-host queues every worker hits the same site. The frontier must split by host and allow one connection per host, a few seconds apart, following robots.txt."
  wrong:
    - "Two million URLs take a few hundred MB, and a frontier usually lives on disk. Not the main worry."
    - "It can happen, but it only wastes storage and a content hash catches it. An IP ban is far worse."
    - "With one domain the DNS lookup happens once and is cached, so DNS load is lower, not higher."
---

## Short answer

The **frontier** (the store of URLs waiting to be fetched) keeps **one queue per host**, each with its own pace. Seen URLs are blocked with a **Bloom filter**, duplicate pages with a **content hash**.

```mermaid
flowchart TD
  F["Frontier: priority, per host"] --> W["Workers fetch pages"]
  W --> S["Store HTML in S3"]
  W --> P["Extract links"]
  P --> D["URL seen?"]
  D -->|"no"| F
```

**3 points to say:**

1. One queue and one pace per host, following robots.txt.
2. A Bloom filter blocks seen URLs, a hash blocks duplicate pages.
3. ~400 pages/s, ~100 TB/month.

## 1. What numbers come out of the estimate?

Like handing out flyers: you don't knock on one door 100 times a minute. 1 billion pages a month ≈ **400 pages/s**; at ~100 KB a page ≈ **100 TB/month**: object storage, not a DB.

## 2. What is in the frontier?

- **Priority**: pages that change often or matter most are fetched first.
- **Per host**: one queue per host; a worker takes only hosts whose turn has come (1–5 seconds apart).
- **robots.txt**: cached per host; respect `Disallow` and `Crawl-delay`.

## 3. Dedup and traps?

| Problem | How |
| --- | --- |
| URL already seen | normalise URLs, Bloom filter (rare false "seen", accepted) |
| Duplicate content | content hash; near-duplicates use SimHash |
| Endless calendar pages | cap depth and pages per host |

## Follow-up questions

- **A worker dies mid-fetch?** Taken URLs carry a lease; when it expires they go back to the frontier.
- **When to refetch?** By how often a page changes: news hourly, static pages monthly.
- **Trap:** "More workers means faster." The limit is the pace per host; you need many hosts in parallel.
