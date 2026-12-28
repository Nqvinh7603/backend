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
    - "Without per-call timeouts one hung call uses up the whole 15 s, leaving no time for another attempt."
---

## Short answer

First decide how long the request may take, say 15 seconds. Each LLM call gets a smaller timeout, and only one layer retries, so that attempts × timeout stays under those 15 seconds.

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
3. Every retry costs more tokens.

## 1. Stacked retries multiply the LLM calls

The provider returns a 503 just as a user clicks "Summarize". Anthropic's SDK retries twice on its own, which makes 3 calls. Around it sits `@Retryable` with 3 attempts, so 3 × 3 = 9. If each call may wait 60 seconds, the thread can be held for 9 minutes, long after the user closed the tab.

The trouble is that few people know the SDK is already retrying. Spring AI 2 relies on the SDK's retries for OpenAI and Anthropic. For Ollama and Mistral it does its own, up to 10 by default, configured under `spring.ai.retry`.

## 2. Split a 15-second deadline across two attempts

```yaml
spring.ai.anthropic.max-retries: 1   # OpenAI: spring.ai.openai.max-retries
# no @Retryable on top: a single retry layer
# per-call timeout 6 s × 2 attempts < 15 s deadline
```

Two attempts take at most 12 seconds, which leaves 3 for the pause between them. Let the SDK own the retry, since it reads `retry-after`. If the provider asks for 30 seconds, though, the SDK may really wait that long, so the total deadline still needs its own guard.

## 3. Timeouts and `finish_reason` when streaming

For a streamed answer, a single timeout is not enough. Set one for the first token and another for silence between two chunks. When the stream ends, look at `finish_reason` (`stop_reason` at Anthropic), because an answer cut off halfway still arrives as HTTP 200.

## Follow-up questions

- **What about a 429?** If you called too fast, back off and try again. If the monthly quota is gone, retrying is useless.
- **What do you return once the deadline passes?** A clear error or a fallback answer, right away.
- **Trap:** Raising the deadline to 60 seconds to get fewer errors. Users wait four times longer and nine calls are still nine calls.
