---
title: "Calling an LLM from the backend: timeouts, retries, streaming and fallbacks"
description: "An LLM call is a slow, flaky third party that bills per token. How to set a deadline, retry the right status codes, stream over SSE, stop the LLM from taking the whole service down, and review AI-written integration code."
date: 2026-11-27
area: system-design
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [llm, timeout, retry-backoff, streaming, sse, spring-ai, fallback]
coverIcon: "lucide:bot"
---

> **Backend in the AI era** series: **1. Calling an LLM from the backend** · [2. LLM API cost and latency](/en/posts/chi-phi-va-do-tre-llm-api) · [3. Prompt injection and LLM application security](/en/posts/prompt-injection-va-bao-mat-ung-dung-llm) · [4. Reviewing AI-written code](/en/posts/duyet-code-ai-viet) · [5. RAG with pgvector](/en/posts/rag-postgresql-pgvector) · [6. Hybrid search](/en/posts/tim-kiem-lai-full-text-vector-rerank) · [7. Observability for LLM calls](/en/posts/observability-cho-llm-call) · [8. Evaluating LLM output](/en/posts/danh-gia-output-llm) · [9. Tool calling and agents](/en/posts/goi-tool-va-agent-trong-backend) · [10. An AI-agent-friendly codebase](/en/posts/codebase-than-thien-voi-ai-agent)

:::summary
```mermaid
flowchart LR
  R["Request, 15 s deadline"] --> B["Bulkhead: 20 slots"]
  B --> P["Primary provider"]
  P -- "429, 5xx, timeout" --> F["Fallback"]
  P -- "stream" --> C["Client via SSE"]
```

- An LLM is a slow third party (seconds to tens of seconds), often overloaded, billed per token: wrap it like any dependency.
- Set one **deadline** for the whole request; stacked retry layers multiply both waiting time and the bill.
- Retry only 429, 5xx and network errors, honouring `retry-after`; a 400 means fix the request, retrying is pointless.
- Streaming over SSE gets the first words out early, but errors can arrive after HTTP 200.
- **Fallbacks** in a fixed order (another model, a default answer), logging which branch was used each time.

**Read on if:** your service is about to call an LLM API inside a user request, or you're about to review AI-written LLM integration code.
:::

::::sheet
### An LLM is a slow, expensive dependency
- Latency grows with the tokens generated: 1–60 s, not 50 ms
- Transient errors follow the provider's global load: 429, 5xx, overloaded
- Every retry pays for the tokens again
- Output isn't deterministic and can be cut off at the token limit

### Four wrappers
- **Deadline** for the whole request, client timeout below it
- **Retry** in one layer, transient codes only, with jitter, honouring `retry-after`
- **Bulkhead** just for the LLM, no shared threads with checkout
- **Fallback** to another model or a default answer

### Interview points
- Why not keep the default retries? → The OpenAI and Anthropic SDKs retry twice on their own; Spring AI with Ollama or Mistral tries up to 10 times, waiting up to 3 minutes.
- When do you switch to an async job? → When one call exceeds ~30 s or the proxy's timeout.
::::

## 1. The problem

An order page calls an LLM to summarise orders. One afternoon the provider slows to **40 seconds** and returns 429 for 30% of requests. Default retries hold each request for minutes; after 90 seconds all 200 Tomcat threads are stuck and the checkout API in the same service returns 503.

## 2. Key idea

LLM APIs differ from ordinary REST APIs in timing, error types and the price of each attempt. The wrapping is familiar: deadlines, bounded retries, bulkheads, fallbacks.

| | Ordinary REST API | LLM API |
| --- | --- | --- |
| Latency | 50–300 ms | 1–60 s, growing with output tokens |
| Transient errors | rare | 429 per tokens/minute, 5xx, overload |
| Price of one attempt | near zero | per token; a retry pays again |
| Mid-response errors | rare | a stream that returned 200 can still get an error event |

Stacked retries multiply: your 3 × the framework's 10 × the HTTP client's 3 is **90 calls** for one button click.

### 2.1 Which calling style?

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Synchronous, no stream | short output: classification, JSON extraction, under ~5 s | long answers for people to read |
| Stream over SSE | chat, the user reads as it arrives | you need complete JSON before using it |
| Async job (`202`, poll) | over ~30 s, long documents, batches | the user needs the answer now |

Three rules: one **overall deadline**, every inner timeout below it; **one retry layer**, attempts × timeout < deadline; a dedicated **bulkhead** for the LLM so a slow LLM can't drag the whole service down.

## 3. In Java

Your job is the bulkhead and the fallback.

```java
@Service
class OrderSummaryService {
    private final ChatClient chat;
    private final Semaphore llmSlots = new Semaphore(20);   // at most 20 concurrent LLM calls

    OrderSummaryService(ChatClient.Builder builder) {
        this.chat = builder.defaultSystem("Summarise the order in 3 sentences.").build();
    }

    String summarize(String orderText) {
        if (!llmSlots.tryAcquire()) return FALLBACK;        // no slot: return now, don't queue
        try {
            return chat.prompt().user(orderText).call().content();
        } catch (RuntimeException e) {                      // timeout or error after retries
            return FALLBACK;
        } finally { llmSlots.release(); }
    }
    static final String FALLBACK = "No summary yet. See the order details below.";
}
```

Other languages: Go `context.WithTimeout`, Node.js `AbortSignal.timeout()`. Official SDKs usually retry by default.

::::deep[Spring AI retries, truncated output and streaming]
- For OpenAI and Anthropic, Spring AI 2 uses the SDK's retries: set `spring.ai.openai.max-retries` or `spring.ai.anthropic.max-retries`. `spring.ai.retry.*` only applies to other providers (Ollama, Mistral) and tries up to 10 times by default: fine for background jobs, wrong for a user waiting on a request. Keep at most 2 calls, with a timeout below the deadline.
- An answer cut off at the token limit still returns HTTP 200: Anthropic reports `stop_reason: "max_tokens"`, OpenAI `finish_reason: "length"`. Truncated is not success, especially when you expect JSON.
- An SSE stream needs a timeout **between chunks** (e.g. `Flux.timeout(Duration.ofSeconds(10))`) and a total cap; an error after HTTP 200 must reach the client as an error event.
- A circuit breaker (Resilience4j) opens when the error or slow-call rate crosses a threshold, so you stop burning threads and money on a provider that's down.
::::

## 4. Working with AI

**Hand to AI:** an adapter around `ChatClient`, WireMock tests simulating 429 with `retry-after`, 500, a 30 s slow response, a stream cut mid-way.

**Check in AI-written code:**

- [ ] There's an overall deadline; the client timeout is below it.
- [ ] Only one retry layer (not SDK plus Spring AI plus `@Retryable`).
- [ ] No retries on 400, 401, 403; 429 honours `retry-after`.
- [ ] The LLM has its own bulkhead, not a pool shared with critical APIs.
- [ ] Truncated output isn't treated as success; each call logs model, tokens, time and fallback branch.

## 5. Exercises

### Exercise 1: Review "retry to be safe"

The AI added the code below, saying "handles transient provider errors". `application.properties` keeps Spring AI's defaults. Find the bugs, show how to prove them, fix it.

```java
@Retryable(retryFor = Exception.class, maxAttempts = 3)
public String classify(String ticket) {
    return chat.prompt().user(ticket).call().content();
}
```

::::deep[Solution to Exercise 1]
- Two stacked retry layers: `@Retryable` 3 times × the SDK's 3 calls makes 9 calls. One ticket can hold a thread for tens of minutes.
- `retryFor = Exception.class` retries 400s too: paying for tokens 3 times for an error that will certainly repeat.
- No deadline: nothing stops the waiting after the user has left.
- Proof: WireMock returning 429 forever, count requests reaching the stub and measure the time; return 400 and assert exactly 1 request.
- Fix: drop `@Retryable`, set `max-retries: 1` (2 calls), a 10 s timeout, a bulkhead and a fallback.
::::

### Exercise 2: Read an incident

15 minutes after enabling "suggested replies" for 100% of users: LLM call p99 goes from 4 s to 38 s, the 429 rate from 0 to 30%. Tomcat has 200/200 threads busy and the checkout API (same service) fails 25% of the time. Diagnose it, say what you do in the first 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 2]
- **Diagnosis:** the provider's rate limit (tokens/minute) is exceeded, retries stretch every request, and the LLM shares the thread pool with checkout, dragging the whole service down.
- **15 minutes:** turn the feature off with a flag (or back to 10%); checkout recovers as soon as threads are freed.
- **Root fix:** a dedicated bulkhead, an overall deadline, one retry layer honouring `retry-after`, a circuit breaker, a "no suggestion yet" fallback. Get the rate limit raised first, then roll out gradually by measured tokens/minute.
::::

## Summary

- An LLM is a slow, expensive, often overloaded dependency: wrap it like any third party.
- One overall deadline, one retry layer.
- Retry 429 (honouring `retry-after`), 5xx, network errors; never 400.
- A dedicated bulkhead and a fallback so a slow LLM can't take the service down.

Read more: [Part 2: LLM API cost and latency](/en/posts/chi-phi-va-do-tre-llm-api).

## Useful phrases for interviews

- "Every timeout inside the call chain must be shorter than the request deadline."
- "Three nested retry layers turned one click into ninety calls: a retry storm."
- "We add jitter to the backoff so clients don't retry in lockstep."
- "LLM calls get their own bulkhead, so a slow provider can't take checkout down."
- "We stream tokens over server-sent events to cut the time to the first word."
- "If the primary model times out, we fall back to a smaller one and log it."
- "A 529 means the provider is overloaded, not that our request is wrong."
