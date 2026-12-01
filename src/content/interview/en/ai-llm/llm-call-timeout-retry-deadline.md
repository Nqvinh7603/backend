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

Set **one overall deadline** for the request (say 15 s), **a per-call LLM timeout smaller than that**, and keep **a single retry layer** so that **attempts × timeout < deadline**.

```mermaid
flowchart TD
  U["Request: 15 s deadline"] --> C["Call the LLM,<br/>smaller timeout"]
  C -->|"5xx, 429"| R["One retry layer,<br/>honor retry-after"]
  R --> C
  R -->|"deadline reached"| X["Fallback"]
  C -->|"200"| F["Check finish_reason"]
```

**3 points to say:**

1. The SDK, Spring AI (default **10 attempts**) and `@Retryable` **all retry already**: stacked, the call count **multiplies**; turn some off and **keep one layer**.
2. One call takes **1–60 s** and **every attempt pays for tokens again**; **never retry 4xx**; cap attempts on a 429 from an exhausted monthly budget.
3. **Streaming**: time out on the **first token** and on **silence between chunks**; a truncated answer is still **HTTP 200**, so check the stop reason.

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

- **Streaming**: set a timeout for the **first token** (say 5 s) and for the **idle gap between chunks**, instead of one read timeout for a long answer.
- **Check the stop reason**: an answer cut off by the token limit is still **HTTP 200** but not a success.
- **A 429 from an exhausted monthly spend limit** has no `retry-after` and will fail forever: cap attempts after a 429.

## Follow-up questions

- **Calls longer than 30 s?** Turn them into async jobs (202 + poll or webhook).
- **What stands out?** Counting the maximum calls when retry layers stack.
- **Trap:** "More retries to be safe." Fine for cheap APIs, wrong for APIs billed by token that take tens of seconds.

::::deep[Counting calls when retries stack]
With defaults: the SDK client tries 1 + 2 = 3 times, Spring AI retry wraps it 10 times, `@Retryable` wraps that 3 times: up to 3 × 10 × 3 = **90 calls** for one user request, each possibly 30 seconds and billed in tokens. With backoff up to 3 minutes, a request can hang for tens of minutes. Keep one layer and set `max-attempts` so that `max-attempts × timeout + total backoff < deadline`.
::::
