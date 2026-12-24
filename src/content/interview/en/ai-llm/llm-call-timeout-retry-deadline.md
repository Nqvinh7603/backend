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
  question: "A request has a 15 s deadline. The provider SDK already makes up to 3 calls, and `@Retryable` with 3 attempts wraps it. The problem and the fix?"
  options:
    - "None; more retry layers means fewer errors for users"
    - "Just raise the deadline to 60 s so all the retries have time to run"
    - "Calls multiply, each attempt paying for tokens again; keep one retry layer"
    - "Drop the per-call timeouts and keep only the overall request deadline"
  answer: 2
  why: "Stacked retry layers multiply the number of calls, each costing tokens and time. Keep one layer so attempts × per-call timeout < deadline; raising the deadline only makes users wait longer."
  wrong:
    - "The SDK's 3 calls times `@Retryable`'s 3 gives up to 9 calls: past the 15 s deadline, and each one is billed."
    - "Users wait four times longer while the call count and the token bill still multiply as before."
    - "Without per-call timeouts one hung call eats the whole 15 s, leaving no time for another attempt."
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
2. Don't retry 4xx errors, except 429.
3. Every attempt pays for tokens again.

## 1. Why are the defaults dangerous?

Like three people each told "if the call fails, call again": each redials 3 times, making 9 calls, all costing money.

- The provider SDK retries by itself: Anthropic's retries twice, so 3 calls.
- Spring AI 2 uses the SDK's retries for OpenAI and Anthropic; for Ollama or Mistral it retries 10 times by default (`spring.ai.retry`).
- Wrap that in `@Retryable` with 3 attempts: up to 9 calls, each 1–60 seconds and costing tokens.

## 2. What does a lean configuration look like?

```yaml
spring.ai.anthropic.max-retries: 1   # OpenAI: spring.ai.openai.max-retries
# no @Retryable on top: a single retry layer
# per-call timeout 6 s × 2 attempts < 15 s deadline
```

## 3. What else does streaming need?

- A timeout for **the first token** and for **silences** between chunks.
- An answer cut off midway is still HTTP 200: check the stop reason (`finish_reason`; Anthropic calls it `stop_reason`).

## Follow-up questions

- **What about a 429 from rate limits?** Retry a few times with backoff; a monthly quota exhausted won't be fixed by retrying.
- **What when the deadline passes?** Return a clear error or a fallback answer, don't keep waiting.
- **Trap:** "Raise the deadline and the errors go away." Users just wait longer and you burn more tokens.
