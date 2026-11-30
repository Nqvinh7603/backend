---
title: "Prompt caching is on but the LLM bill didn't drop: why, and how do you fix it?"
level: senior
access: pro
order: 320
subtopic: cost-observability
tags: [llm, prompt-caching, cost]
posts: [chi-phi-va-do-tre-llm-api]
related: [llm-cost-estimation-tokens, llm-reduce-latency-p99]
---

## Short answer

Provider prompt caching is **a prefix cache**: the start of the prompt must be **byte-for-byte identical** across requests. Common breakers: **the current time or a request id at the top of the system prompt**, **tool order changing** on each startup, **JSON with unsorted keys**, or a prompt **below the minimum length**. Fix: **stable parts first, changing parts last**, then **check the cache-read token count**.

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

## Summary

- Prefix cache: byte-for-byte identical.
- Keep time, request ids, unstable tool order out of the prefix.
- Check cache-read tokens with tests and metrics.
- A constantly changing prefix can cost more than no caching.

## Follow-up questions

- **Sparse traffic, 20 minutes apart?** The 5-minute cache expires in between; consider the 1-hour TTL if reads offset the higher write price.
- **Routing across models?** One cache per model; splitting traffic drops the hit rate.
- **Trap:** "Turning caching on makes it cheaper automatically." An unstable prefix never hits, and with Anthropic you also pay the write premium.

::::deep[Working out the break-even for the 1-hour TTL]
With the 5-minute TTL: write 1.25×, read ~0.1×. With 1 hour: write 2×, read ~0.1×. The extra write cost is 0.75× the prefix's input price; each read instead of a rewrite saves about 1.15× (versus a 5-minute write). If within an hour there's at least one read that would have missed with the 5-minute TTL, the 1-hour TTL has usually paid for itself. Measure the real gaps between requests before choosing.
::::
