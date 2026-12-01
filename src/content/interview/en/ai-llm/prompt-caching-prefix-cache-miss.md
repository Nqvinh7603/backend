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
---

## Short answer

Prompt caching is a **prefix cache**: the start of the prompt must be **byte-for-byte identical** across requests. Fix it by putting **the fixed part first and the changing part last**, then **checking cache-read tokens**.

```mermaid
flowchart TD
  A["Tools: fixed order"] --> B["System: fixed documents"]
  B -->|"end of cacheable part"| C["Changing part: date, history"]
  C --> D["New question"]
  D -->|"check"| E["Cache-read tokens > 0"]
```

**3 points to say:**

1. Usual culprits: **a time or request id at the top of the system prompt**, **tool order changing**, **unsorted JSON keys**, a prompt **below the minimum length**.
2. Render order is **tools → system → messages**; the cache **is per model**, so routing across models splits it.
3. Verify with **a test of two back-to-back requests** and **a cache-read ratio metric**; with Anthropic, a prefix that keeps changing **costs more than no cache**.

## 1. How do the providers work (November 2026)?

| | Anthropic | OpenAI |
|---|---|---|
| Enable | Mark `cache_control` or automatic | Automatic, prefixes from ~1,024 tokens |
| Lifetime | 5 minutes (reads refresh it), optional 1 hour | Managed by the provider |
| Price | Write 1.25× (5 min) or 2× (1 h) input price; read ~0.1× or less | Cached tokens cheaper |
| Check | `usage.cache_read_input_tokens` | `usage.input_tokens_details.cached_tokens` |

Caches are **per model**: routing across several models **fragments the cache**.

## 2. How do you order the prompt?

```java
String system = POLICY_DOC + "\nDate: " + LocalDate.now();   // stable first, date (not time) last
```

- The request render order **tools → system → messages** decides what the prefix is.
- Keep **tools** and **JSON keys** in a stable order.

## 3. How do you verify it?

- **Test**: send two requests in a row, assert cache-read tokens **> 0**.
- **Metric**: cache-read share of input tokens per feature; alert when it drops.
- With Anthropic, a prefix that changes every request is **worse than no caching**: you pay the write price every time.

## Follow-up questions

- **Sparse traffic, 20 minutes apart?** The 5-minute cache expires in between; consider the 1-hour TTL if reads offset the higher write price.
- **Routing across models?** One cache per model; splitting traffic drops the hit rate.
- **Trap:** "Turning caching on makes it cheaper automatically." An unstable prefix never hits, and with Anthropic you also pay the write premium.

::::deep[Working out the break-even for the 1-hour TTL]
With the 5-minute TTL: write 1.25×, read ~0.1×. With 1 hour: write 2×, read ~0.1×. The extra write cost is 0.75× the prefix's input price; each read instead of a rewrite saves about 1.15× (versus a 5-minute write). If within an hour there's at least one read that would have missed with the 5-minute TTL, the 1-hour TTL has usually paid for itself. Measure the real gaps between requests before choosing.
::::
