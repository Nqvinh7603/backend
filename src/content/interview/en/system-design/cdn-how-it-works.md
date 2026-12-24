---
title: "What is a CDN, how does it work, and what does it do for a system?"
level: junior
access: pro
order: 220
subtopic: building-blocks
tags: [cdn, edge, caching]
posts: [nguyen-tac-scalability-performance-availability]
related: [http-caching-cache-control-etag, what-is-cache-where-to-cache, overload-protection-traffic-spike]
quiz:
  question: "The `/account` page returns each user's private data and goes through a CDN. Which `Cache-Control` header fits?"
  options:
    - "`private` or `no-store`, so the CDN never keeps personal responses"
    - "`public, max-age=31536000, immutable` to offload the origin most"
    - "`public, max-age=60`, since a short TTL makes leaks harmless"
    - "No header, the CDN figures out which pages are personal"
  answer: 0
  why: "A CDN cache is shared by everyone, so a cached personal response shows one user's data to another, even for 60 seconds. A one-year `immutable` is only for files with a hash in the name."
  wrong:
    - "A `public` response is kept by the CDN and served to everyone, so other users would get your account page for a year."
    - "For those 60 seconds the CDN still serves one user's page to others. A short TTL only shortens the leak."
    - "A CDN does not understand page content. Without a header it follows its default rules and may cache a personal response."
---

## Short answer

A **CDN** is a network of **edge servers** holding **copies of content** near users, instead of every request going to the **origin**. Benefits: **faster**, **lighter origin**, **DDoS** shielding.

```mermaid
flowchart TD
  U["User"] --> E{"Nearest edge<br/>has a copy?"}
  E -->|"hit"| R["Served from edge"]
  E -->|"miss"| O["Fetch from origin"]
  O -->|"store per Cache-Control"| R
```


**3 points to say:**

1. Hits served at the edge, misses ask origin.
2. Hashed file names cache for a year.
3. Personal responses: `private` or `no-store`.

## 1. How does a request pass through a CDN?

Like a convenience-store chain: the item is stocked at the shop near you, and only when it runs out does the shop call the central warehouse.

1. The user is routed to the nearest **PoP** (server location).
2. **Hit**: the edge has a fresh copy → returns it.
3. **Miss**: the edge asks the origin, stores it per the **`Cache-Control`** header, then returns it.

## 2. What to cache, and for how long?

| Content | Header |
|---|---|
| Hashed JS/CSS (`app.3f9a.js`) | `max-age=31536000, immutable` |
| Public pages | `s-maxage=60` |
| Per-user responses | `private` or `no-store` |

A CDN cache is **shared by everyone**: cache a personal response and one user sees another's data.

## 3. How do you clear cache after changes?

- **Rename the file** (with a hash): most reliable.
- **Purge** via the CDN API, taking seconds to minutes.
- **Short TTLs** for content that changes unpredictably.

## Follow-up questions

- **Can a CDN cache APIs?** Yes for public GETs identical for everyone, with short TTLs.
- **Why a low hit rate?** Cache keys with junk query strings like `?utm_source=`.
- **Trap:** "With a CDN the origin carries no load." A full purge sends all traffic back to origin.
