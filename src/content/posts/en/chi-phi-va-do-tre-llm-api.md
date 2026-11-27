---
title: "LLM API cost and latency: tokens, prompt caching, batching and model choice"
description: "LLM bills and p99 latency grow with tokens, not with request counts. How to estimate cost per task, keep the prefix stable so prompt caching hits, batch work that isn't urgent, pick a smaller model only with quality measured, and set per-user token budgets."
date: 2026-11-27
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [llm, token, prompt-caching, batch-api, latency, cost]
coverIcon: "lucide:coins"
---

> **Backend in the AI era** series: [1. Calling an LLM from the backend](/en/posts/goi-llm-tu-backend) · **2. LLM API cost and latency** · [3. Prompt injection and LLM application security](/en/posts/prompt-injection-va-bao-mat-ung-dung-llm) · [4. Reviewing AI-written code](/en/posts/duyet-code-ai-viet) · [5. RAG with pgvector](/en/posts/rag-postgresql-pgvector) · [6. Hybrid search](/en/posts/tim-kiem-lai-full-text-vector-rerank) · [7. Observability for LLM calls](/en/posts/observability-cho-llm-call) · [8. Evaluating LLM output](/en/posts/danh-gia-output-llm) · [9. Tool calling and agents](/en/posts/goi-tool-va-agent-trong-backend) · [10. An AI-agent-friendly codebase](/en/posts/codebase-than-thien-voi-ai-agent)

:::summary
```mermaid
flowchart LR
  S["Fixed part: system prompt, tools, documents"] --> M["Model"]
  Q["Changing part: the question"] --> M
  M --> O["Output tokens: most expensive, slowest"]
  S -. "prompt cache" .-> M
```

- Money and time are counted in tokens: input tokens × input price + output tokens × output price; output tokens cost and take far more.
- Measure cost per completed task, not per request; retries and tool loops all add up.
- Prompt caching only hits when the start of the prompt is byte-for-byte identical: fixed part first, changing part after.
- Send work that isn't urgent through a Batch API: roughly half price, results within 24 hours.
- A smaller model can be tens of times cheaper; switch only when your quality checks say it still passes.

**Read on if:** your LLM bill grows faster than your traffic, or the p99 of an AI feature is several seconds.
:::

::::sheet
### The formula
- Cost = input tokens × input price + output tokens × output price
- Latency ≈ time to first token + output tokens × time per token
- Count per completed task, including retries and tool-call rounds

### Five levers
- **Prompt caching**: a fixed prefix, cache reads cost much less
- **Batch**: about 50% off, results within 24 hours
- **Smaller model**: up to tens of times cheaper, quality must be measured
- **Fewer output tokens**: length limits, ask for brevity
- **Fewer input tokens**: fewer RAG chunks, summarised history

### Interview points
- Why doesn't the cache hit? → The prefix changes: current time, request id, tool order.
- Fastest way to cut p99? → Fewer output tokens, and streaming.
::::

## 1. The real problem

A support chatbot attaches 30 pages of policy (about 20,000 tokens) to every question. 50,000 questions a day is 1 billion input tokens; at an assumed price of 3 USD per million tokens, the input alone is 3,000 USD a day. p99 is 9 seconds.

## 2. Why it's expensive and slow

**Key idea:** providers bill and spend time per token, so cost follows the length of the prompt and the answer, not the number of requests.

```mermaid
flowchart LR
  A["System prompt 1,500"] --> T["Input tokens: 23,000"]
  B["Tool definitions 800"] --> T
  C["Policy document 20,000"] --> T
  D["History and question 700"] --> T
  T --> M["Model"]
  M --> R["Output tokens: 400"]
```

Two things people miss:

- Output tokens cost several times more than input tokens (typically 4–8× at the major providers, November 2026), and they're generated one after another, so they dominate latency.
- Tokens aren't characters. The same content often takes more tokens in Vietnamese than in English, and switching models can switch tokenizers: measure with the provider's token-counting API, don't estimate from character counts.

| Component | Effect on cost | Effect on latency |
| --- | --- | --- |
| Input tokens | linear in length | raises time to first token |
| Output tokens | most expensive per token | close to linear: 1,000 tokens at 50 tokens/s is 20 s |
| Retries, tool-call rounds | each round resends the full context | adds up |

This arithmetic holds for every provider and every language; only the price list differs.

## 3. Mental model

**Key idea:** give each task a token budget the way you give it a latency budget, then use the cheapest levers first: caching, batching, fewer tokens, and only then a different model.

| Lever | Use when | Don't use when |
| --- | --- | --- |
| Prompt caching | the start of the prompt is long and repeated (system prompt, documents, tools) | the prompt is below the provider's minimum (often about 1,024 tokens) |
| Batch API | nightly jobs, bulk classification, embeddings | a user is waiting |
| Smaller model, or routing by difficulty | narrow tasks: classification, extraction | there are no quality checks to compare with |
| Output token limit | answers for a reader, JSON with a schema | you need long text intact (it gets cut off) |
| Fewer input tokens (fewer RAG chunks, summarised history) | context keeps growing over time | the dropped chunk holds what's needed |
| Caching answers by key | the exact same question repeats (FAQ) | the answer depends on each user's own data |

Estimate before building, [back-of-the-envelope](/en/posts/uoc-luong-back-of-the-envelope) style: tasks per day × tokens per task × price.

## 4. In Java

**Key idea:** read `Usage` after every call, tag metrics by model, and check each user's token budget before calling.

```java
String answer(String userId, String question) {
    String key = "llm:tokens:" + userId + ":" + LocalDate.now(ZoneOffset.UTC);
    long used = Optional.ofNullable(redis.opsForValue().get(key)).map(Long::parseLong).orElse(0L);
    if (used > DAILY_TOKEN_LIMIT) throw new TooManyRequestsException("Daily limit reached");

    ChatResponse res = chat.prompt()
            .system(POLICY_PROMPT)          // the fixed part, always first: the cache can hit
            .user(question)                 // the changing part, after it
            .call().chatResponse();

    Usage usage = res.getMetadata().getUsage();
    String model = res.getMetadata().getModel();
    meter.counter("llm.tokens", "model", model, "type", "input").increment(usage.getPromptTokens());
    meter.counter("llm.tokens", "model", model, "type", "output").increment(usage.getCompletionTokens());

    redis.opsForValue().increment(key, usage.getTotalTokens());
    redis.expire(key, Duration.ofDays(2));
    return res.getResult().getOutput().getText();
}
```

Other languages: the Python, Node.js and Go SDKs all return `usage` with every response; the field names differ by provider. A per-user budget is a [rate limiting](/en/posts/rate-limiting-thuat-toan-va-redis) problem with the unit changed from requests to tokens.

::::deep[Prompt caching: how it works, prices and how to verify (November 2026)]

- Both Anthropic and OpenAI cache by **prefix**: the start of the prompt must match the previous request exactly. One different byte near the top (current time, request id, tool order, JSON with unsorted keys) loses the cache for everything after it.
- **Anthropic**: mark the block to cache with `cache_control`, or enable automatic caching at the request level. The default lifetime is 5 minutes (each read refreshes it), with a 1-hour option. Cache writes cost more than normal input (1.25× for 5 minutes, 2× for 1 hour); cache reads cost about 0.1× or less on newer models. Verify with `usage.cache_read_input_tokens`.
- **OpenAI**: caching is automatic for prefixes from about 1,024 tokens; cached reads are discounted (the docs say "up to 95%"). Verify with `usage.input_tokens_details.cached_tokens`.
- The cache is per model: routing across several models splits it.

An Anthropic request over HTTP with the policy cached:

```json
{
  "model": "<model-id>",
  "max_tokens": 1024,
  "system": [
    { "type": "text", "text": "<30 pages of policy>", "cache_control": { "type": "ephemeral" } }
  ],
  "messages": [{ "role": "user", "content": "How many days do I have to return an item?" }]
}
```

Redoing the example from section 1: requests arrive continuously (less than 5 minutes apart), so the cache stays warm. 1 billion tokens read from cache at 0.1× is about 300 USD/day instead of 3,000 USD, plus a little for cache writes. Time to first token also drops because the provider doesn't reprocess 20,000 tokens.
::::

::::deep[Batch APIs, model routing and token-based rate limits]

- **Batch**: Anthropic Message Batches and the OpenAI Batch API both cost about 50% less than normal calls, with results within 24 hours at most. Results can come back in any order: always set a `custom_id` and join on it. With OpenAI, batches don't count toward the standard rate limits.
- **Routing**: send to a small model first, escalate to a large one only when the small model is unsure or an automatic check fails. Measure per completed task: a cheap model that needs 3 calls isn't necessarily cheaper. Before building a multi-model chain, try the strong model at a lower reasoning effort.
- Prices vary hugely between models of the same provider (up to tens of times, November 2026), and price lists change every few months, so keep prices in configuration, not in code.
- Provider **rate limits** count requests per minute and tokens per minute (input, output). A long prompt can hit the token limit while the request count is still low.
- **Latency**: streaming doesn't reduce total time but gets the first word out early ([part 1](/en/posts/goi-llm-tu-backend)); cutting output tokens is the clearest way to cut p99.
- Caching answers by key follows the [cache-aside](/en/posts/cache-aside-va-invalidation) pattern: the key includes the normalised question, the prompt version and the model; change the prompt, change the key.
::::

## 5. Working with AI

**Key idea:** AI writes LLM calls that work but rarely thinks about tokens; you check prompt order, limits and metrics.

**Hand to the AI:** a script that estimates cost from real `usage` logs, grouping tokens by feature and model; a test that checks the prompt prefix doesn't change between two requests.

**Check yourself in AI-written code:**

- [ ] The fixed part of the prompt (system, tools, documents) comes first; it contains no current time or request id.
- [ ] Tool lists and JSON inside the prompt have a fixed order.
- [ ] Each feature has an output token limit.
- [ ] Every call records input, output and cache-read tokens by model and feature.
- [ ] There's a token budget per user or tenant, checked before the call.
- [ ] Non-urgent work goes through batch, not 16 threads on the normal API.
- [ ] Prices live in configuration, not hard-coded.

**Sample prompt:**

```text
This is the code that builds the prompt and calls the LLM for the customer-support feature.
1. List the parts of the prompt in the order they're sent; mark which parts change between two requests.
2. Point out everything that changes the prefix (time, ids, tool order, maps with unsorted keys).
3. Estimate input and output tokens per request, and the cost per day at 50,000 requests, with prices as variables.
4. Propose changes ordered by savings. Don't change the code yet.
```

## 6. Exercises for the AI era

**Key idea:** train judgment: find what breaks the cache, choose batch or normal calls, read an unusual bill.

### Exercise 1: Review "prompt caching enabled"

The AI changed the code, described as "enabled prompt caching, cost will drop 90%". A day later, `cache_read_input_tokens` is still 0. Find the bug and fix it.

```java
String system = "Today is " + LocalDateTime.now() + ".\n" + POLICY_DOC;
chat.prompt().system(system).user(question).call().content();
```

::::deep[Solution to Exercise 1]
`LocalDateTime.now()` sits at the top of the system prompt, so the prefix changes every second and the cache never hits; worse, every request also pays the cache-write price.

Fix: put `POLICY_DOC` first, move the date to the end (or into the user message), and use the date only, not the time. Verify with a test that sends two requests in a row and asserts that cached read tokens are above 0; add a metric for the cache-read ratio so you see when it drops.
::::

### Exercise 2: Choose how to classify 200,000 reviews every night

The AI offers two options: **the normal API with 16 threads** and **a Batch API**. Results are needed by 8 a.m. the next day. Choose, explain, and state what would change your choice.

::::deep[Solution to Exercise 2]
Pick the **Batch API**: about half the price, no 429 and retry handling of your own for 200,000 requests, and 24 hours is an upper bound that's usually beaten. Submit right after midnight; if it isn't done by 6 a.m., run what's missing through the normal API.

Switch to normal calls when you need results within minutes (moderating content before it's shown), or when your provider has no batch for that model. Then use a smaller model and cap concurrent calls according to the rate limit.
::::

### Exercise 3: Read a bill that tripled

Daily requests are flat, but this week's bill is 3× last week's. Dashboard: input tokens per request went from 6,000 to 19,000 and the cache-read ratio from 70% to 2%, starting with Tuesday's deploy. Diagnose it, say what you do in 15 minutes, and how you fix the root cause.

::::deep[Solution to Exercise 3]
- Tuesday's deploy made two changes. The prompt got longer: full conversation history or more RAG chunks. The prefix changed: for example the user's name inserted at the top of the system prompt, or tool order changing on every startup.
- 15 minutes: diff Tuesday's prompt against the previous version; roll back or switch off with a feature flag if you find it.
- Root fix: move per-user parts after the fixed part, sort tools by name, cap the history turns or summarise old history. Alert when the cache-read ratio drops below a threshold or the average input tokens rise more than 30%.
::::

## Remember

- [ ] Compute the cost of one task from input tokens, output tokens and prices, including retries.
- [ ] Explain why output tokens dominate latency.
- [ ] Order a prompt so the cache hits, and verify it with cached read tokens.
- [ ] Know when to use a Batch API and when not to.
- [ ] Set per-user token budgets and token metrics by model.
- [ ] Review AI-written code with the checklist in section 5, hunting for prefix breakers.

References (checked November 2026): [Spring AI usage](https://docs.spring.io/spring-ai/reference/api/usage-handling.html), [Claude prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching), [OpenAI prompt caching](https://developers.openai.com/api/docs/guides/prompt-caching), [OpenAI Batch API](https://developers.openai.com/api/docs/guides/batch).

## Useful phrases for interviews

- "We budget tokens per task the same way we budget latency."
- "Prompt caching only hits if the prefix is byte-for-byte identical."
- "A timestamp at the top of the system prompt breaks the cached prefix."
- "Streaming doesn't cut total latency, but it cuts time to first token."
- "The nightly classification runs through the batch API at about half the price."
- "Model routing only pays off if we measure cost per completed task."
- "A cheaper model that needs three retries isn't cheaper per task."
