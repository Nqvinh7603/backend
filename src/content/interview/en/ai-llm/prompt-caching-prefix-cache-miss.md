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

The provider reuses its cache only when the start of the prompt matches byte for byte. Change something near the top and everything after it is processed again. Put fixed parts first and changing parts last.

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

## 1. A timestamp at the start causes cache misses

The first request's system prompt opens with `Now: 2026-12-01T10:15:03Z`. The next one says `10:15:04Z`. The two prompts part ways at the seconds digit, so the 10,000 tokens of policy text behind it are processed again without a word having changed.

With Anthropic you lose a little more. Writing to the 5-minute cache costs 25% more than normal input, so those 10,000 tokens are billed like 12,500, every time.

## 2. Order the prompt: tools, system, messages

Anthropic assembles tools, then system, then messages. Follow that order:

1. Tool descriptions, sorted by name so an app restart doesn't reorder them.
2. Fixed instructions and documents.
3. Date and time, user data, the question.

Any JSON in the fixed part needs its keys in one consistent order. That part also has to be long enough: below the model's minimum, the provider skips the cache without an error.

## 3. Test and monitor cache-read tokens

Write a test that sends two requests in a row and checks that the second has more than 0 cache-read tokens. In production, chart that share per feature and alert when it falls. Someone adding the customer's name at the top is enough to send it close to 0, and since the answers stay correct, nobody notices.

## Follow-up questions

- **What if requests are split across models?** Each model has its own cache, so each one hits less often.
- **Does a longer TTL help?** Yes, when requests are far apart. If the start differs every time, nothing reads the entry however long it lives.
- **Trap:** Making the system prompt very short so it matches more easily. The timestamp is still there, and the prompt may now be below the minimum size for caching.
