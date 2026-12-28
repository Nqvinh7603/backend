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
    - "500 workers call one site at once: IP bans, maybe taking the site down"
  answer: 3
  why: "Without per-host queues every worker hits the same site. The frontier must split by host and allow one connection per host, a few seconds apart, following robots.txt."
  wrong:
    - "Two million URLs take a few hundred MB, and a frontier usually lives on disk. Not the main worry."
    - "It can happen, but it only wastes storage and a content hash catches it. An IP ban is far worse."
    - "With one domain the DNS lookup happens once and is cached, so DNS load is lower, not higher."
---

## Short answer

The frontier is the store of URLs waiting to be fetched. It keeps one queue per host and releases URLs at that host's pace.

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

## 1. Estimating 400 pages/s and 100 TB a month

A month has about 2.6 million seconds, so 1 billion pages is close to 400 per second. At roughly 100 KB a page, a month takes about 100 TB. So the HTML goes to object storage such as S3 and the DB keeps only URLs and their status.

## 2. Per-host queues in the frontier keep sites from going down

Suppose one shared queue holds 2 million URLs from a single domain. If 500 workers all call that site, it may go down and your crawler's IPs get banned.

So each host gets its own queue and one connection, with fetches 1–5 seconds apart. Cache robots.txt per host and follow `Disallow` and `Crawl-delay`. Pages that matter most or change often are fetched first.

## 3. Dropping duplicate URLs, duplicate content and endless pages

`example.com/a` and `example.com/a#top` are the same page, so normalise the URL before asking the Bloom filter. The filter uses little RAM but now and then wrongly says "seen", in which case the crawler misses a page, and that is acceptable.

Two different URLs can still return the same content. Compare hashes to avoid storing it twice, and use SimHash for pages that differ by a few words. Calendar pages have a "next month" link that never ends, so cap the depth and the number of pages per host.

## Follow-up questions

- **What if a worker dies mid-fetch?** Each URL is taken with a lease. If it expires before the work is done, the URL goes back to the frontier.
- **When do you refetch a page?** By how often it changes: news pages hourly, static pages monthly.
- **Trap:** More workers may not make it faster, because each host has its own pace. At one page every 2 seconds per host, reaching 400 pages/s takes about 800 hosts in parallel.
