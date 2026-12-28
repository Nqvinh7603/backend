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

A CDN is a network of servers close to users (the edge) that keep copies of content, so fewer requests reach the original server (the origin). Pages load faster, the origin carries less load, and DDoS traffic meets an extra layer.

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

## 1. The edge serves its copy on a hit and asks the origin on a miss

A browser in Hanoi loads `app.3f9a.js` while the origin sits in Singapore. The CDN sends the request to the nearest group of servers, called a PoP:

1. The edge looks for a fresh copy. If it has one (a hit), it returns it right away.
2. If not (a miss), the edge asks the origin, stores the response according to the `Cache-Control` header, then returns it.

The next person who loads that file gets a hit.

## 2. The `Cache-Control` header for each kind of content

| Content | Header |
|---|---|
| Hashed JS/CSS (`app.3f9a.js`) | `max-age=31536000, immutable` |
| Public pages | `s-maxage=60` |
| Per-user responses | `private` or `no-store` |

Everyone shares the CDN's cache. If `/account` goes out with `public, max-age=60`, then for those 60 seconds someone else opening the page may see your details. With no header, the CDN follows its default rules and may cache it too.

## 3. Renaming a file is more reliable than purging the cache

Change the JS and the hash in its name changes too, so the browser asks for a new URL and cannot get the old version. That is why hashed files can be cached for a year.

An HTML page has to keep its URL, so give it a short TTL or call the CDN's purge API after an update. A purge takes seconds to minutes and can't remove copies in browsers.

## Follow-up questions

- **Can a CDN cache an API?** Yes, for public GETs that return the same thing to everyone, with a short TTL.
- **Why would the hit rate be low?** Often the cache key includes junk query strings like `?utm_source=`.
- **Trap:** Purging everything at peak hour makes every request miss and hit the origin together. Purge only the URLs that changed.
