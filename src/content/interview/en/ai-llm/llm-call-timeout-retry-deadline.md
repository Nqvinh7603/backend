---
title: "A service calls an LLM inside a user request: how do you set timeouts and retries?"
level: senior
access: pro
order: 120
subtopic: llm-calls
tags: [llm, timeout, retry-backoff, spring-ai]
posts: [goi-llm-tu-backend, timeout-retry-va-circuit-breaker]
related: [llm-streaming-sse-vs-async-job, llm-provider-outage-fallback, timeout-retry-backoff-jitter]
---

## Short answer

Set **one overall deadline** for the request (say 15 s), **a per-call LLM timeout smaller than that**, and keep **a single retry layer**: retry only **429, 5xx and connection errors**, honour the `retry-after` header, add jitter, so that **attempts × timeout < deadline**. **Don't retry 400, 401, 403**. Add **a dedicated bulkhead** for LLM calls and **a fallback** when time runs out.

## 1. Why are the defaults dangerous?

- Response time grows with the number of generated tokens: **1–60 s**, not 50 ms.
- **Retries exist at several layers**:
  - Anthropic's official SDK **retries twice** by default.
  - Spring AI 2.1 has `spring.ai.retry.*` (default **10 attempts**, starting at 2 s, ×5, up to 3 minutes) plus the client's `spring.ai.openai.max-retries`.
  - Add `@Retryable` on top and the call count **multiplies**.
- Every attempt means **paying for tokens again**.

## 2. A lean configuration?

```properties
spring.ai.openai.timeout=10s
spring.ai.openai.max-retries=0          # no client-level retries
spring.ai.retry.max-attempts=2          # keep a single layer
spring.ai.retry.backoff.initial-interval=500ms
spring.ai.retry.backoff.max-interval=2s
spring.ai.retry.on-client-errors=false  # no retries on 4xx
```

## 3. What else do you need?

- **Bulkhead**: a `Semaphore` or dedicated pool; when full, **return the fallback immediately**.
- **Check the stop reason**: an answer cut off by the token limit is still **HTTP 200** but not a success.
- **A 429 from an exhausted monthly spend limit** has no `retry-after` and will fail forever: cap attempts after a 429.

## Summary

- An overall deadline, per-call timeouts below it.
- One retry layer: 429, 5xx, connection errors; honour `retry-after`, add jitter.
- No retries on 4xx; every attempt costs money.
- A dedicated bulkhead, a fallback, check the finish reason.

## Follow-up questions

- **Calls longer than 30 s?** Turn them into async jobs (202 + poll or webhook).
- **What stands out?** Counting the maximum calls when retry layers stack, and isolating the LLM thread pool from critical APIs.
- **Trap:** "More retries to be safe." Fine for cheap APIs, wrong for APIs billed by token that take tens of seconds.

::::deep[Counting calls when retries stack]
With defaults: the SDK client tries 1 + 2 = 3 times, Spring AI retry wraps it 10 times, `@Retryable` wraps that 3 times: up to 3 × 10 × 3 = **90 calls** for one user request, each possibly 30 seconds and billed in tokens. With backoff up to 3 minutes, a request can hang for tens of minutes. Keep one layer and set `max-attempts` so that `max-attempts × timeout + total backoff < deadline`.
::::
