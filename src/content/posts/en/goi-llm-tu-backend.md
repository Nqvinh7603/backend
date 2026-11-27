---
title: "Calling an LLM from the backend: timeouts, retries, streaming and fallbacks"
description: "An LLM call is a slow, flaky third party that bills per token. How to set a deadline, retry the right status codes, stream over SSE, stop the LLM from taking the whole service down, and review AI-written integration code."
date: 2026-11-27
area: system-design
level: senior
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
  P -- "stream" --> C["Client over SSE"]
```

- An LLM is a slow third party (seconds to tens of seconds), often overloaded and billed per token: wrap it like any dependency.
- Set one deadline for the whole request; stacked retry layers multiply both the wait and the bill.
- Retry only 429, 5xx and network errors, honour `retry-after`; a 400 means fix the request, retrying is pointless.
- Streaming over SSE gets the first word out early, but an error can still arrive after HTTP 200.
- Fall back in a fixed order (another model, a default answer) and log which branch each call took.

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
- Why not keep the default retries? → Spring AI defaults to up to 10 attempts with waits up to 3 minutes.
- When do you switch to an async job? → When one call exceeds ~30 s or the proxy's timeout.
::::

## 1. The real problem

The order page calls an LLM to summarise the order. One afternoon the provider slows to 40 seconds and returns 429 for 30% of requests. Default retries hold each request for minutes; all 200 Tomcat threads are stuck after 90 seconds and the checkout API in the same service returns 503 too.

## 2. Why it happens

**Key idea:** an LLM API differs from a normal REST API in latency, error types and the price of each attempt; the wrapping is still a deadline, bounded retries, a bulkhead and a fallback.

Response time is proportional to the number of tokens the model generates. Errors follow the provider's overall load, not your request. Each extra retry layer multiplies the wait:

```mermaid
flowchart LR
  U["User waits at most 15 s"] --> A["Your retry: 3 attempts"]
  A --> S["Framework retry: 10 attempts"]
  S --> H["HTTP client retry: 3 attempts"]
  H --> P["LLM provider"]
```

Three layers like this mean up to 90 calls for one button click. It happens in every language: the Go, Node.js and Python SDKs all ship their own retries.

| | Normal REST API | LLM API |
| --- | --- | --- |
| Latency | 50–300 ms | 1–60 s, grows with output tokens |
| Transient errors | rare | 429 on tokens per minute, 5xx, overloaded (Anthropic returns 529) |
| Cost of one attempt | close to 0 | billed per token, a retry pays again |
| Mid-response errors | rare | a stream that already returned 200 can still emit an error event |
| Result | deterministic | different each time, can be cut off at the token limit |

## 3. Mental model

**Key idea:** treat the LLM as a slow, expensive, unreliable dependency; choose how to call it based on whether a user is waiting.

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Synchronous, no streaming | short output: classification, JSON extraction, under ~5 s | long answers for a human reader |
| Stream over SSE | chat, the user reads word by word | you need the complete JSON before you can use it |
| Async job (202, then poll or webhook) | over ~30 s, long documents, bulk work | the user needs the answer now |
| Retry | 429 (per `retry-after`), 5xx, connection errors | 400, 401, 403, monthly spend cap reached |
| Fall back to another model | the task tolerates lower quality | the output was only quality-checked with the primary model |

Three rules:

- One **overall deadline** per request; every inner timeout is shorter.
- **One retry layer**: attempts × per-attempt timeout < deadline.
- The LLM gets its own **bulkhead** (a semaphore or a separate pool) so a slow LLM can't drag the whole service down.

## 4. In Java

**Key idea:** Spring AI gives you a compact `ChatClient`; your job is to remove extra retries, set timeouts and wrap it in a bulkhead with a fallback.

```java
@Service
class OrderSummaryService {
    private final ChatClient chat;
    private final Semaphore llmSlots = new Semaphore(20); // at most 20 concurrent LLM calls

    OrderSummaryService(ChatClient.Builder builder) {
        this.chat = builder.defaultSystem("Summarise the order in 3 sentences.").build();
    }

    String summarize(String orderText) {
        if (!llmSlots.tryAcquire()) return FALLBACK;            // no slot: answer now, don't queue
        try {
            return chat.prompt().user(orderText).call().content();
        } catch (RuntimeException e) {                          // timeout or error after retries ran out
            return FALLBACK;
        } finally {
            llmSlots.release();
        }
    }

    static final String FALLBACK = "No summary yet. See the order details below.";
}
```

Other languages: Go uses `context.WithTimeout` across the call chain; Node.js uses `AbortSignal.timeout()`; Anthropic's official SDKs retry twice by default, so adding your own retry makes two layers. General third-party wrapping is in [Timeouts, retries, circuit breakers and bulkheads](/en/posts/timeout-retry-va-circuit-breaker).

::::deep[Spring AI configuration: two retry layers and timeouts]

Spring AI 2.1 (November 2026) has two retry layers for OpenAI: the framework's `spring.ai.retry.*` and the HTTP client's `max-retries`. The `spring.ai.retry` defaults are 10 attempts, starting at 2 seconds, multiplied by 5 each time, capped at 3 minutes: fine for a background job, wrong for a request a user is waiting on.

```properties
spring.ai.openai.api-key=${OPENAI_API_KEY}
spring.ai.openai.chat.model=${LLM_MODEL}
# per-call timeout (default 60 s), shorter than the request deadline
spring.ai.openai.timeout=10s
# keep one retry layer: turn off the client's retries
spring.ai.openai.max-retries=0
spring.ai.retry.max-attempts=2
spring.ai.retry.backoff.initial-interval=500ms
spring.ai.retry.backoff.multiplier=2
spring.ai.retry.backoff.max-interval=2s
# don't retry 4xx (except 429)
spring.ai.retry.on-client-errors=false
```

Property names change between major versions (1.x used `spring.ai.openai.chat.options.model`). Check the docs page of the provider module you use before copying.
::::

::::deep[Streaming over SSE: a timeout between chunks and errors after HTTP 200]

```java
@GetMapping(value = "/chat", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
Flux<String> chat(@RequestParam String q) {
    return chat.prompt().user(q).stream().content()
            .timeout(Duration.ofSeconds(10))    // stop if no chunk arrives within 10 s
            .take(Duration.ofSeconds(60))       // cap the whole stream at 60 s
            .onErrorResume(e -> Flux.just("\n[The answer was interrupted, please try again]"));
}
```

- Reactor's `timeout(Duration)` applies to the first chunk and to the gap between consecutive chunks, which is what you want to measure on a stream.
- A provider can return HTTP 200 and then send an error event mid-stream. Anthropic's docs state that the SDK doesn't retry an error inside a stream; once half a sentence has reached the user, a retry can't be stitched back in, so report the interruption.
- Proxies and load balancers have their own read timeouts. Nginx defaults to `proxy_read_timeout 60s` and buffers responses: SSE needs `proxy_buffering off` (see [Reverse proxy, Nginx](/en/posts/reverse-proxy-nginx-routing)). This one-way push is compared with WebSocket in [Realtime communication](/en/posts/giao-tiep-realtime-va-message-broker).
::::

::::deep[Without a framework: HttpClient, retrying on `retry-after` and a deadline]

```java
static HttpResponse<String> sendWithRetry(HttpClient http, HttpRequest req, Instant deadline)
        throws IOException, InterruptedException {
    for (int attempt = 1; ; attempt++) {
        HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
        int status = res.statusCode();
        boolean retryable = status == 429 || status >= 500;         // 529 overloaded is within >= 500
        if (!retryable || attempt == 3) return res;
        long waitMs = res.headers().firstValue("retry-after")
                .flatMap(OrderSummaryClient::seconds).map(s -> s * 1000)
                .orElse((long) (500 * Math.pow(2, attempt - 1) * (0.5 + Math.random()))); // backoff + jitter
        if (Instant.now().plusMillis(waitMs).isAfter(deadline)) return res; // can't make the deadline: stop
        Thread.sleep(waitMs);
    }
}

static Optional<Long> seconds(String value) {
    try { return Optional.of(Long.parseLong(value.trim())); } catch (NumberFormatException e) { return Optional.empty(); }
}
```

- `HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(10))` sets a timeout for the whole call; `HttpClient.newBuilder().connectTimeout(...)` covers connecting.
- Anthropic's error docs: the SDK follows the `x-should-retry` header when present, otherwise it retries 408, 409, 429 and every 5xx, with backoff from 0.5 to 8 seconds. A 429 caused by the monthly spend cap has no `retry-after` and keeps failing until access resumes, so cap the attempts after a 429.
- This is the same frame as any third party in [Third-party integration](/en/posts/tich-hop-api-ben-thu-ba): a dedicated adapter, timeouts, retries, logging.
::::

::::deep[Truncated output, ordered fallbacks and async jobs]

- An answer cut off at the token limit still returns HTTP 200. Anthropic returns `stop_reason: "max_tokens"`, OpenAI Chat Completions returns `finish_reason: "length"`. In Spring AI: `chatResponse.getResult().getMetadata().getFinishReason()`. A truncated answer isn't a success, especially when you're waiting for JSON.
- A common fallback order: the same model in another region or from another provider → a smaller model → a default answer or hiding the feature. The fallback model needs its own quality checks; a prompt written for one model doesn't necessarily work well on another.
- A circuit breaker (Resilience4j) opens when the error rate or slow-call rate passes a threshold, so you stop burning threads and money on a provider that's down.
- Tasks over ~30 s (summarising long documents, bulk processing) should be jobs: return `202 Accepted` with an id, a worker calls the LLM, the client polls or gets a webhook. The approach and idempotency keys are in [REST API async jobs and idempotency keys](/en/posts/rest-api-async-job-va-idempotency-key).
- The cost and latency of each call, prompt caching and model choice are in [part 2](/en/posts/chi-phi-va-do-tre-llm-api).
::::

## 5. Working with AI

**Key idea:** AI writes an LLM adapter quickly but tends to leave every default in place; you check the deadline, the number of retry layers and the error paths yourself.

**Hand to the AI:** writing the adapter around `ChatClient`, WireMock tests that simulate a 429 with `retry-after`, a 500, a 30 s slow response and a stream that breaks mid-way; generating a dashboard of errors by status code.

**Check yourself in AI-written code:**

- [ ] There is one overall deadline for the user request; the client timeout is shorter than it.
- [ ] Only one retry layer (no stacking of SDK, Spring AI and `@Retryable`); attempts × timeout < deadline.
- [ ] No retries on 400, 401, 403; a 429 reads `retry-after`.
- [ ] LLM calls have their own bulkhead, not a pool shared with critical APIs.
- [ ] Output truncated at the token limit isn't treated as success.
- [ ] Streams have a timeout between chunks and handle errors arriving after HTTP 200.
- [ ] Every call logs the model, token counts, latency and the fallback branch.

**Sample prompt:**

```text
This is an adapter that calls an LLM inside a user request; the deadline is 15 s and the service runs 200 threads.
1. List every retry layer present (SDK, Spring AI, annotations) and the maximum number of calls per request.
2. Compute the worst-case wait when the provider keeps returning 429.
3. Point out which status codes are retried but shouldn't be.
4. Write WireMock tests: 429 with retry-after 2, 500 twice then 200, a 30 s slow response.
Don't change the code until I agree with the results of 1–3.
```

## 6. Exercises for the AI era

**Key idea:** train judgment: count the retries in AI-written code, choose how to call, read an overload incident.

### Exercise 1: Review a "retry to be safe" added by AI

The AI added the code below, described as "added retries to tolerate transient provider errors". `application.properties` keeps Spring AI's defaults. Find the bug, say how you'd prove it, then fix it.

```java
@Retryable(retryFor = Exception.class, maxAttempts = 3)
public String classify(String ticket) {
    return chat.prompt().user(ticket).call().content();
}
```

::::deep[Solution to Exercise 1]
- Two stacked retry layers: `@Retryable` 3 attempts × Spring AI's default 10 attempts, waiting up to 3 minutes each. One ticket can hold a thread for tens of minutes.
- `retryFor = Exception.class` also retries a 400 (ticket too long, malformed request): paying for the tokens 3 times for an error that will certainly repeat.
- No deadline: nothing stops the chain of waits after the user has left.
- Proof: a WireMock test that keeps returning 429, counting the requests hitting the stub and timing the call; return 400 and assert there was exactly 1 request.
- Fix: drop `@Retryable`, configure `spring.ai.retry` with 2 attempts and short backoff as in section 4, a 10 s timeout, a bulkhead and a fallback.
::::

### Exercise 2: Choose between two designs for document summaries

A user uploads an 80-page contract; each summary takes 40–70 seconds. The AI offers two options: **a synchronous endpoint streaming over SSE** and **an async job** (`202` + id, poll the status). Pick one, explain why, and state what would change your choice.

::::deep[Solution to Exercise 2]
Pick the **async job**. 40–70 s exceeds the default read timeout of many proxies (Nginx: 60 s); a user reloading the page triggers a new call and pays again; a job stores its result, can be re-run with an idempotency key and is decoupled from web threads.

Streaming fits better when the output is text read progressively and the call takes under about 30 s (chat). If you later split the document and summarise the parts in parallel to finish under 20 s, you can go back to synchronous streaming.
::::

### Exercise 3: Read an incident

15 minutes after enabling "suggested replies" for 100% of users: p99 of LLM calls rises from 4 s to 38 s, the 429 rate from 0 to 30%. Tomcat has 200/200 busy threads, and the checkout API (same service) fails 25% of requests. Diagnose it, say what you do in the next 15 minutes, and how you fix the root cause.

::::deep[Solution to Exercise 3]
- Diagnosis: the provider's rate limit (counted in tokens per minute) was exceeded, retries stretch every request, and the LLM shares a thread pool with checkout, so it drags the whole service down.
- 15 minutes: turn the feature off with a feature flag (or back to 10% of users) and reduce retries; checkout recovers as soon as threads are released.
- Root fix: a dedicated bulkhead for the LLM, an overall deadline, one retry layer honouring `retry-after`, a circuit breaker and a "no suggestion yet" fallback. Request a higher rate limit before going to 100%, and roll out gradually (canary) by measured tokens per minute.
::::

## Remember

- [ ] Explain how an LLM API differs from a normal REST API in latency, error types and the cost of each attempt.
- [ ] Set one overall deadline and compute the maximum number of calls when retry layers stack.
- [ ] Know which codes to retry (429, 5xx, network errors) and which not to (400, 401, 403).
- [ ] Choose between a synchronous call, SSE streaming and an async job.
- [ ] Wrap the LLM in a bulkhead and a fallback so a slow LLM can't take the service down.
- [ ] Review AI-written LLM adapters with the checklist in section 5.

References (checked November 2026): [Spring AI ChatClient](https://docs.spring.io/spring-ai/reference/api/chatclient.html), [Spring AI OpenAI Chat (retry, timeout)](https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html), [Claude API errors](https://platform.claude.com/docs/en/api/errors).

## Useful phrases for interviews

- "Every timeout inside the call chain must be shorter than the request deadline."
- "Three nested retry layers turned one click into ninety calls: a retry storm."
- "We add jitter to the backoff so clients don't retry in lockstep."
- "LLM calls get their own bulkhead, so a slow provider can't take checkout down."
- "We stream tokens over server-sent events to cut the time to the first word."
- "If the primary model times out, we fall back to a smaller one and log it."
- "A 529 means the provider is overloaded, not that our request is wrong."
