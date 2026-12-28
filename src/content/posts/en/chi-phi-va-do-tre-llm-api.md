---
title: "LLM API cost and latency: tokens, prompt caching, batching and model choice"
description: "A chatbot sends 30 pages of policy with every question, and reading them costs $2,000 a day. We go step by step through prompt caching, shorter answers, batching and only then a smaller model, with the money worked out each time."
date: 2026-11-27
area: system-design
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [llm, token, prompt-caching, batch-api, latency, cost]
coverIcon: "lucide:coins"
---

> **Backend in the AI era** series: [1. Calling an LLM from the backend](/en/posts/goi-llm-tu-backend) · **2. LLM API cost and latency** · [3. Prompt injection and LLM application security](/en/posts/prompt-injection-va-bao-mat-ung-dung-llm) · [4. Reviewing AI-written code](/en/posts/duyet-code-ai-viet) · [5. RAG with pgvector](/en/posts/rag-postgresql-pgvector) · [6. Hybrid search](/en/posts/tim-kiem-lai-full-text-vector-rerank) · [7. Observability for LLM calls](/en/posts/observability-cho-llm-call) · [8. Evaluating LLM output](/en/posts/danh-gia-output-llm) · [9. Tool calling and agents](/en/posts/goi-tool-va-agent-trong-backend) · [10. An AI-agent-friendly codebase](/en/posts/codebase-than-thien-voi-ai-agent)

:::summary
LLM API cost and latency follow tokens, so two chatbots with the same number of questions can differ by a factor of ten or more. If your prompt is long and repeated, turn on caching first: it saves the most and leaves the answers unchanged. If you want speed, make the model write less. Move to a cheaper model last, once you can measure quality.
:::

::::sheet
### How to calculate LLM API cost and latency
- Cost = input tokens × input price + output tokens × output price
- Latency ≈ time to first token + output tokens × time per token
- Count the whole task, including retries and tool-call rounds

### Five ways to cut cost and latency
- **Prompt caching** makes a repeated prompt start cheaper
- The **Batch API** is 50% off, with results within 24 hours
- A smaller model costs far less, but measure its quality
- Ask for short answers to reduce output tokens
- Send fewer RAG chunks and summarise history to cut input tokens

### Interview points
- Why doesn't the cache hit? → A timestamp, request id or tool order changes the prompt start.
- How do you cut p99? → Ask the model for shorter answers.
::::

A shop's support chatbot sends 30 pages of policy with every question, about 20,000 tokens. It gets 50,000 questions a day, which makes 1 billion input tokens. At December 2026 prices, Claude Sonnet 5.6 costs $2 per million input tokens and $10 per million output tokens, so the reading alone costs $2,000 a day. Answers average 400 tokens, which adds another $200. And users still complain that it is slow: p99 is 9 seconds.

Splitting the bill into those two lines already tells you where to start. More than nine tenths of the money pays for the model to read the same 30 pages it read for the previous question.

## Cutting input cost with prompt caching

A provider can keep the work it has already done on the start of a prompt. This is prompt caching. When a later request opens in exactly the same way, that part is billed at the cache-read price, $0.10 per million tokens for Sonnet 5.6. The billion tokens above drop to about $100 a day, and the first word arrives sooner too.

In return, writing to the cache costs 25% more than normal input, and an entry lives only 5 minutes from its last use. A chatbot with a steady stream of customers pays almost only for reads. An internal feature with a few questions an hour writes entries that usually expire before they are read again, so caching makes it more expensive.

"Exactly the same" means byte for byte, counted from the start of the prompt. So the order in which you assemble the prompt decides whether the cache hits:

```mermaid
flowchart LR
  S["Fixed part: system prompt, tools, documents"] --> M["Model"]
  Q["Changing part: the question"] --> M
  M --> O["Output tokens: most expensive, slowest"]
  S -. "prompt cache" .-> M
```

Put a timestamp, a request id or the customer's name at the top and everything after it has to be computed again. The tool list matters as well: Claude places tools before the system prompt, so an app that restarts and registers its tools in a different order loses the cache.

With Claude, caching is not on by default. In Spring AI, set `spring.ai.anthropic.chat.cache-options.strategy=SYSTEM_ONLY`, because the default is `NONE`. A prompt below the minimum length (512 tokens on current Claude models) is skipped without any error. After turning it on, check that `getCacheReadInputTokens()` in `usage` is above 0 instead of trusting the configuration.

## Cutting p99 latency with shorter answers

Most of the 9 seconds is spent writing the answer. The model reads a prompt fairly quickly, but output tokens are generated one after another. An answer twice as long takes nearly twice as long, and each output token costs five times as much as an input token. To bring p99 down, ask for brevity in the prompt itself ("at most 5 sentences"), or ask for JSON with a schema.

Many people set `max_tokens` and think they are done. It only caps the number of tokens. When the limit is hit the answer is cut off, because the model doesn't know the limit and can't plan for it. Recent Claude models also think before answering, and that is billed as output too, so lower `effort` for easy jobs.

For chat, stream the words to the user. The total time is the same, but they can start reading early, so the wait bothers them less.

## Cutting cost with the Batch API and a cheaper model

Nobody is sitting there waiting for you to classify 200,000 old tickets or write an end-of-day summary. Send those through the Batch API at half the price, with results within 24 hours.

Judging by the price list, changing the model looks like the biggest win. Claude Haiku 5.5 costs one twentieth of Sonnet 5.6, as long as the prompt stays within 100,000 tokens, and it is usually good enough for classification and extraction. I would still leave it until last, because the earlier steps barely touch the quality of the answers and this one can. Have a [set of questions to score against](https://steelreed.com/en/posts/danh-gia-output-llm/) before you switch.

## Limiting and measuring tokens per user

One person running a script against the chatbot all night is enough to push the cost far beyond the numbers above. So you need a limit per user, and token counts recorded after each call:

```java
String answer(String userId, String question) {
    String key = "llm:tokens:" + userId + ":" + LocalDate.now(ZoneOffset.UTC);
    long used = Optional.ofNullable(redis.opsForValue().get(key)).map(Long::parseLong).orElse(0L);
    if (used > DAILY_TOKEN_LIMIT) throw new TooManyRequestsException("Daily quota used up");

    ChatResponse res = chat.prompt()
            .system(POLICY_PROMPT)          // fixed part, always first: the cache can hit
            .user(question)                 // changing part, after it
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

The limit is checked before the call and updated after it, so a few concurrent requests can go slightly over. For a daily limit that is acceptable. One more thing: with Claude, `getPromptTokens()` already includes tokens read from the cache. To turn tokens into money correctly, count the cached part separately, because on Sonnet 5.6 the two prices are twenty times apart.

## Exercises

### Exercise 1: Fix prompt caching that is on but never hits

An AI-written PR says "prompt caching enabled, costs will drop 90%". A day later, cache-read tokens are still 0. Find the bug and fix it.

```java
String system = "Today is " + LocalDateTime.now() + ".\n" + POLICY_DOC;
chat.prompt().system(system).user(question).call().content();
```

::::deep[Solution for Exercise 1]
`LocalDateTime.now()` sits at the top of the system prompt and gives a different string on every call, so the cache can never hit. Worse, each request may also pay the cache-write price.

Put `POLICY_DOC` first and the date at the end or in the user message, and use only the date, without the time. To prove the fix, send two requests in a row and check that the second one reads more than 0 tokens from the cache. In production, add an alert for when the cache-read rate drops.
::::

### Exercise 2: Find out why the LLM bill tripled after a deploy

The number of requests hasn't changed, but this week's bill is 3 times last week's. The dashboard shows input tokens per request going from 6,000 to 19,000 and the cache-read rate from 70% to 2%, starting with Tuesday's deploy. What happened, what do you do in the first 15 minutes, and what is the real fix?

::::deep[Solution for Exercise 2]
Tuesday's release did two things at once. The prompt got longer, perhaps because it now sends the full conversation history or more document chunks. The start of the prompt also keeps changing, perhaps because the user's name was inserted at the top or the tool order differs after each restart.

In the first 15 minutes, compare real prompts from the two versions, then roll back or switch the feature flag off.

The real fix: put per-user content after the fixed part, sort tools by name, and trim or summarise long histories. Add alerts for a falling cache-read rate and for average input tokens rising by more than 30%, so that next time you know the same day.
::::

## Useful phrases for interviews

- "We budget tokens per task the same way we budget latency."
- "Prompt caching only hits if the prefix is byte-for-byte identical."
- "A timestamp at the top of the system prompt breaks the cached prefix."
- "Streaming doesn't cut total latency, but it cuts time to first token."
- "The nightly classification runs through the batch API at about half the price."
- "Model routing only pays off if we measure cost per completed task."
- "A cheaper model that needs three retries isn't cheaper per task."
