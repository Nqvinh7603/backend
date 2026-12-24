---
title: "Prompt caching is on but the LLM bill didn't drop: why, and how do you fix it?"
level: senior
access: pro
order: 320
subtopic: cost-observability
tags: [llm, prompt-caching, cost]
posts: [chi-phi-va-do-tre-llm-api]
related: [llm-cost-estimation-tokens, llm-reduce-latency-p99]
quiz:
  question: "Prompt caching is on but the cache read rate is near 0. The system prompt starts with `Now: 2026-12-01T10:15:03Z`. How do you fix it?"
  options:
    - "Raise the cache TTL so cached entries live longer between requests"
    - "Switch to another model that caches each request better"
    - "Put fixed parts first; move the time and other changing parts to the end"
    - "Shrink the system prompt so the cache matches more easily"
  answer: 2
  why: "The cache works on prefixes that must match byte for byte; a timestamp at the start gives every request a new prefix. A longer TTL does not help, and a very short prompt falls below the minimum cacheable length."
  wrong:
    - "Longer-lived entries still go unread, because every request has a different prefix from the timestamp on."
    - "Every model caches by prefix; the timestamp at the top still makes each request a new prefix."
    - "The timestamp at the top still breaks the prefix, and a very short prompt falls below the minimum size for caching."
---

## Short answer

Prompt caching **caches by prefix**: the start of the prompt must be **byte-for-byte identical** across requests. Put **the fixed part first and the changing part last**, then **check the cache-read tokens**.

```mermaid
flowchart TD
  A["Tools: fixed order"] --> B["System: fixed documents"]
  B -->|"end of cacheable part"| C["Changing part: date, history"]
  C --> D["New question"]
  D -->|"check"| E["Cache-read tokens > 0"]
```

**3 points to say:**

1. A time or ID at the start breaks the cache.
2. Tool order and JSON keys must be stable.
3. The cache is tied to each model.

## 1. Why is the cache hit rate near 0?

Like a dictionary with a bookmarked page: if the first letter differs you open the wrong page and start over. A system prompt starting with `Now: 2026-12-01T10:15:03Z` gives every request a different prefix, so nothing ever hits.

## 2. How do you order the prompt?

- With Anthropic, the prefix runs in this order: tools → system → messages.
- Start: fixed instructions, tool descriptions in a fixed order.
- End: current time, user data, the question.
- Sort JSON keys consistently; the prompt must exceed the minimum length to be cached.

## 3. How do you check it?

- A test sending two requests in a row, asserting the second has cache-read tokens.
- A metric of cache-read token share per feature.
- With Anthropic, cache writes cost extra: a constantly changing prefix costs more than no cache.

## Follow-up questions

- **What does routing across models do?** Caches are per model, so splitting traffic means fewer hits.
- **Does a longer TTL help?** No, if the prefix still differs each time.
- **Trap:** "Turning on prompt caching saves money automatically." An unstable prefix never hits.
