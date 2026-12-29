---
title: "Calling an LLM from the backend: timeouts, retries, streaming and fallbacks"
description: "The LLM provider slows to 40 seconds and checkout goes down with it, although checkout uses no AI. How to cap LLM calls, set one time limit for the whole request, retry in a single layer, and decide when to stream or use a job."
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
Treat the LLM as a slow partner that is often overloaded: give it a limited number of slots, set one time limit for the whole request, and let only one layer retry. When time runs out, return a default so the rest of the page keeps working. Stream long answers, and move anything over half a minute to a job.
:::

::::sheet
### LLM APIs are slow and often fail temporarily
- Response time grows with the tokens generated, from 1 to 60 seconds.
- An overloaded provider returns temporary errors, 429 or 5xx.
- If you time out and call again, the first call may still be billed.
- Answers can differ between calls or be cut off at the token limit.

### Four ways to protect a service that calls an LLM
- Set one **deadline** for the whole request, with a shorter timeout per call.
- **Retry** temporary errors in one layer, with jitter, following `retry-after`.
- Use a **bulkhead** so a slow LLM can't take all of checkout's threads.
- Prepare a **fallback**: another model or a default answer.

### Interview points
- Why not keep the default retries? → There are too many. In Spring AI, Anthropic calls retry 2 times, OpenAI 3 times, Ollama and Mistral up to 10 times, waiting up to 3 minutes each time.
- When do you switch to an async job? → When one call takes over about 30 seconds or exceeds the proxy's timeout.
::::

The order page got a small new box: an AI summary of the order in three sentences. It ran quietly for a few weeks. Then one afternoon the provider slowed to 40 seconds and answered 429 to 30% of the calls. After 90 seconds, all 200 Tomcat threads were waiting for summaries. The checkout API lives in the same service and has nothing to do with AI, and it was returning 503 as well.

Customers can still buy without the summary box, but not when checkout fails. So the first job is to separate the two, so that a slow LLM can't break checkout.

## Limit concurrent LLM calls with a Semaphore (bulkhead)

Limit how many LLM calls can run at once. This is called a bulkhead: each dependency gets only part of the resources, so when it is slow the rest keeps running. A `Semaphore` is enough:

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

Notice that `tryAcquire()` doesn't wait. With no slot free it returns the default straight away, because queueing here also holds a thread, and Tomcat would run out of threads as in the incident above. The number 20 comes from your provider's rate limit and from how many threads you are willing to give the LLM; adjust it once you have measurements.

With virtual threads, Tomcat no longer runs out of threads, but you still need this limit. Without it, a slow provider means you send thousands of calls at once and collect even more 429s.

## Retry LLM calls in one layer only

LLM APIs have more temporary failures than ordinary ones, so every library retries for you, often without you knowing. The Anthropic SDK retries twice, and Spring AI gives each attempt a 60-second timeout, so one click can hold a thread for over 3 minutes. For OpenAI, Spring AI retries 3 times by default, and for Ollama and Mistral up to 10.

Wrap your own `@Retryable` around that and the numbers multiply. Pick one layer to do the retrying. I usually leave it to the SDK, since it already understands `retry-after`, and lower the count with `spring.ai.anthropic.max-retries=1`.

Retry only 429, 5xx and network errors. A 400 means the request is wrong, and it will be wrong again. Remember too that when your side times out first, the provider may still finish the work and bill you, so heavy retrying costs real money.

## Set one deadline for the whole request and prepare a fallback

Instead of tuning timeouts one by one, start from how long the user will wait. On this page that is 15 seconds for everything, retries included:

```mermaid
flowchart LR
  R["Request, 15 s deadline"] --> B["Bulkhead: 20 slots"]
  B --> P["Primary provider"]
  P -- "429, 5xx, timeout" --> F["Fallback"]
  P -- "stream" --> C["Client via SSE"]
```

Two calls of at most 7 seconds each (`spring.ai.anthropic.timeout=7s`) plus a short pause fit inside it. That sum misses one case: if the provider sends `retry-after: 30`, the SDK waits the full 30 seconds. To be sure of staying within 15 seconds, run the call in a `CompletableFuture` with `orTimeout`. The user gets an answer on time, while the semaphore slot is released only when the underlying call has really finished.

The fallback can be another model, or just "no summary yet". Log every use of it either way, or the page can show the default text for a week without anyone knowing.

## Choose between waiting, streaming over SSE and a background job

Classification or JSON extraction usually finishes in a few seconds, so just call and wait. Chat is better streamed over SSE so people can read along. By then HTTP 200 has already been sent, so an error halfway has to travel as its own event, and you also need a timeout between chunks, for example `Flux.timeout(Duration.ofSeconds(10))`. Anything over 30 seconds, such as reading a long contract, should return `202` and run in the background.

In every case, check why the model stopped. Hitting the token limit is still an HTTP 200, but the answer is cut off: Anthropic reports `stop_reason: "max_tokens"`, OpenAI `finish_reason: "length"`. If you save that cut-off JSON to the database, you may not find out until days later.

## Exercises

### Exercise 1: Review a @Retryable around an LLM call

AI added the code below, described as "handles temporary provider errors". The app calls Claude through Spring AI with default settings. Find the bugs, say how you would prove them, then fix them.

```java
@Retryable(includes = Exception.class, maxRetries = 2)
public String classify(String ticket) {
    return chat.prompt().user(ticket).call().content();
}
```

::::deep[Solution for Exercise 1]
`@Retryable` runs 3 times and the SDK makes 3 calls each time, so one ticket becomes 9 calls. Each call may wait 60 seconds, so a ticket can hold a thread for over 9 minutes, long after the user has left.

`includes = Exception.class` also retries a 400. The SDK knows that is pointless and doesn't, but the outer layer still sends a request that is certain to fail two more times.

To prove it, have WireMock answer 429 every time and count the requests that arrive. Then answer 400 and check there is exactly 1 request.

The fix: drop `@Retryable`, set `max-retries` to 1, use a short timeout, and add the bulkhead and a default answer.
::::

### Exercise 2: Slow LLM calls use up Tomcat's threads

"Suggested replies" went live for 100% of users 15 minutes ago. LLM call p99 went from 4 to 38 seconds and the 429 rate from 0 to 30%. Tomcat has 200 of 200 threads busy, and the checkout API in the same service fails 25% of the time. What happened, what do you do now, and where is the real fix?

::::deep[Solution for Exercise 2]
The traffic went over the provider's tokens-per-minute limit. Retries made each request longer, and because they share threads with checkout they pulled the whole service down.

First, turn the feature off with its flag, or drop it to 10%. Checkout recovers as soon as the threads are released.

The real fix is a separate bulkhead, one overall time limit, one retry layer, a circuit breaker that stops calling while the provider is failing, and a "no suggestion yet" default. Before turning it back on, ask for a higher limit, then open up gradually based on measured tokens per minute.
::::

## Useful phrases for interviews

- "Every timeout inside the call chain must be shorter than the request deadline."
- "Two nested retry layers turned one click into nine calls: a retry storm."
- "We add jitter to the backoff so clients don't retry in lockstep."
- "LLM calls get their own bulkhead, so a slow provider can't take checkout down."
- "We stream tokens over server-sent events to cut the time to the first word."
- "If the primary model times out, we fall back to a smaller one and log it."
- "A 529 means the provider is overloaded, not that our request is wrong."
