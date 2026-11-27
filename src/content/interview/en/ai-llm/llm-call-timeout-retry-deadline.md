---
title: "A service calls an LLM inside a user request: how do you set timeouts and retries?"
level: senior
access: pro
order: 10
tags: [llm, timeout, retry-backoff, spring-ai]
posts: [goi-llm-tu-backend, timeout-retry-va-circuit-breaker]
related: [llm-streaming-sse-vs-async-job, llm-provider-outage-fallback, timeout-retry-backoff-jitter]
---

## Short answer

Set one overall deadline for the request (say 15 s), make each LLM call's timeout shorter than it, and keep **one** retry layer: retry only 429, 5xx and connection errors, honour the `retry-after` header, add jitter, and make attempts × timeout < deadline. Never retry 400, 401 or 403. Add a dedicated bulkhead for the LLM and a fallback when time runs out.

## Deep dive

### Why the defaults are dangerous

- Latency grows with the number of tokens generated: 1–60 s, not 50 ms.
- Retries live in several layers: Anthropic's official SDKs retry twice by default; Spring AI 2.1 has `spring.ai.retry.*` (default 10 attempts, starting at 2 s, ×5, capped at 3 minutes) plus the client's `spring.ai.openai.max-retries`. Stack a `@Retryable` on top and the call count multiplies.
- Every attempt pays for the tokens again.

### A lean configuration

```properties
spring.ai.openai.timeout=10s
spring.ai.openai.max-retries=0
spring.ai.retry.max-attempts=2
spring.ai.retry.backoff.initial-interval=500ms
spring.ai.retry.backoff.max-interval=2s
spring.ai.retry.on-client-errors=false
```

- Bulkhead: a `Semaphore` or a separate pool; when it's full, return the fallback immediately.
- Check the stop reason: an answer cut off at the token limit is still HTTP 200 but not a success.
- A 429 from the monthly spend cap has no `retry-after` and keeps failing: cap the attempts after a 429.

## Tips & follow-ups

- Follow-up: "What if a call takes more than 30 s?" → make it an async job (202 + poll or webhook).
- Bonus points: count the maximum number of calls when retry layers stack, and keep the LLM's thread pool apart from critical APIs.
- **Common misconception:** "retry a lot to be safe" is fine for cheap APIs, wrong for one billed per token and taking tens of seconds.
