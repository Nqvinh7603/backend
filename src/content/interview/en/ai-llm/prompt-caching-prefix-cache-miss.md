---
title: "Prompt caching is on but the LLM bill didn't drop: why, and how do you fix it?"
level: senior
access: pro
order: 50
tags: [llm, prompt-caching, cost]
posts: [chi-phi-va-do-tre-llm-api]
related: [llm-cost-estimation-tokens, llm-reduce-latency-p99]
---

## Short answer

Provider prompt caching is a **prefix** cache: the start of the prompt must be byte-for-byte identical across requests. Common breakers: the current time or a request id at the top of the system prompt, tool order changing on every startup, JSON with unsorted keys, or a prompt shorter than the minimum. Fix: fixed parts first, changing parts last, then verify the cached-read token count.

## Deep dive

### How it works (November 2026)

- **Anthropic**: mark `cache_control` or enable automatic caching; entries live 5 minutes (each read refreshes them), with a 1-hour option. Cache writes cost 1.25× (5 minutes) or 2× (1 hour) the input price; reads cost about 0.1× or less. Check `usage.cache_read_input_tokens`.
- **OpenAI**: automatic for prefixes from about 1,024 tokens; check `usage.input_tokens_details.cached_tokens`.
- The cache is per model: routing across several models splits it.

### Verifying

```java
String system = POLICY_DOC + "\nDate: " + LocalDate.now();   // fixed part first, the date (no time) after
```

- A test sends two requests in a row and asserts cached read tokens > 0.
- A metric for the cache-read ratio per feature, with an alert when it drops.
- With Anthropic, a prefix that changes on every request is worse than no caching: you pay the write price every time.

## Tips & follow-ups

- Follow-up: "What if traffic is sparse, 20 minutes apart?" → a 5-minute cache expires between requests; consider a longer TTL if the reads make up for the higher write price.
- Bonus points: the request's render order (tools → system → messages) decides what the prefix is.
