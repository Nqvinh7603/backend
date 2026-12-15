---
title: "A service calls an LLM inside a user request: how do you set timeouts and retries?"
level: mid
access: pro
order: 220
subtopic: llm-calls
tags: [llm, timeout, retry-backoff, spring-ai]
posts: [goi-llm-tu-backend, timeout-retry-va-circuit-breaker]
related: [llm-streaming-sse-vs-async-job, llm-provider-outage-fallback, timeout-retry-backoff-jitter]
quiz:
  question: "A request has a 15 s deadline. Spring AI retries 10 times by default, and `@Retryable` adds 3 more on top. The problem and the fix?"
  options:
    - "None; more retry layers means fewer errors for users"
    - "Just raise the deadline to 60 s so all the retries have time to run"
    - "Calls multiply, each attempt paying for tokens again; keep one retry layer"
    - "Drop the per-call timeouts and keep only the overall request deadline"
  answer: 2
  why: "Stacked retry layers multiply the number of calls, each costing tokens and time. Keep one layer so attempts × per-call timeout < deadline; raising the deadline only makes users wait longer."
---

## Short answer

Set **one total deadline** for the request (say 15 s), a **per-call LLM timeout below it**, and keep **one retry layer** so that **attempts × timeout < deadline**.

```mermaid
flowchart TD
  U["Request: 15 s deadline"] --> C["Call the LLM,<br/>smaller timeout"]
  C -->|"5xx, 429"| R["One retry layer,<br/>honor retry-after"]
  R --> C
  R -->|"deadline reached"| X["Fallback"]
  C -->|"200"| F["Check finish_reason"]
```

**3 points to say:**

1. Stacked retry layers multiply the calls.
2. Don't retry 4xx errors.
3. Every attempt pays for tokens again.

## 1. Why are the defaults dangerous?

Like three people each told "if the call fails, call again": each redials 3 times, making 9 calls, all costing money.

- The provider SDK retries by itself.
- Spring AI retries up to 10 times by default.
- Add `@Retryable` with 3 more: up to 30 calls, each 1–60 seconds and costing tokens.

## 2. What does a lean configuration look like?

```yaml
spring.ai.retry.max-attempts: 2          # keep a single retry layer
spring.ai.retry.on-client-errors: false  # don't retry 4xx
# per-call timeout 6 s × 2 attempts < 15 s deadline
```

## 3. What else does streaming need?

- A timeout for **the first token** and for **silences** between chunks.
- An answer cut off midway is still HTTP 200: check the stop reason (`finish_reason`; Anthropic calls it `stop_reason`).

## Follow-up questions

- **What about a 429 from rate limits?** Retry a few times with backoff; a monthly quota exhausted won't be fixed by retrying.
- **What when the deadline passes?** Return a clear error or a fallback answer, don't keep waiting.
- **Trap:** "Raise the deadline and the errors go away." Users just wait longer and you burn more tokens.
