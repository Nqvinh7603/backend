---
title: "An LLM feature has a 9-second p99: how do you bring latency down?"
level: senior
access: pro
order: 60
tags: [llm, latency, streaming, prompt-caching]
posts: [chi-phi-va-do-tre-llm-api, goi-llm-tu-backend]
related: [llm-streaming-sse-vs-async-job, prompt-caching-prefix-cache-miss]
---

## Short answer

**Latency ≈ time to first token + output tokens × time per token.** Output tokens are **generated sequentially**, so **fewer output tokens** is the clearest lever (short instructions, token limits, a lean schema). Then: **streaming** so the first words arrive early, **prompt caching** to cut time to first token on long prompts, **fewer input tokens**, and **a smaller model** for narrow tasks if quality holds.

## 1. What levers are there?

| Lever | Effect | Cost |
|---|---|---|
| Fewer output tokens | Near-linear: 1,000 tokens at 50 tokens/s is 20 s | May omit points |
| Streaming | First words early, same total | Hard to retry midway |
| Prompt caching | Lower time to first token for long prefixes | Prefix must stay stable |
| Fewer input tokens | Fewer RAG chunks, summarised history | Lost context |
| Smaller model | Faster per token | Quality must be measured |
| Parallelism | Split documents, call in parallel | Uses rate limit |

## 2. How do you measure correctly?

- Separate **time to first token** from **generation time**.
- p99 is usually driven by **a few requests with very long output**.
- **Tool rounds add up**: each round is another model call; reduce rounds or **call tools in parallel**.

## 3. Still too slow?

- Tasks **over 30 s**: don't force them down; turn them into **async jobs** (202 + poll or webhook).

## Summary

- Latency is mostly output tokens.
- Fewer output tokens, streaming, prompt caching, fewer input tokens.
- A smaller model only if measured quality holds.
- Over 30 s, go async.

## Follow-up questions

- **Switching to a smaller model, how do you check quality?** Run the golden set on both models and compare before switching.
- **Perceived latency vs total time?** If the first words show at 500 ms, users will wait 10 s; streaming improves perception, not the total.
- **Trap:** "A shorter prompt is much faster." Input tokens affect time to first token; total time is mostly output tokens.

::::deep[Why output tokens are the bottleneck]
The model processes all input tokens **in parallel** in one pass (prefill), but generates output tokens **one at a time** (decode), each depending on the previous. 2,000 input tokens may prefill in a few hundred ms, while 1,000 output tokens at 50 tokens/s take 20 seconds. That's why asking for compact output (a strict JSON schema, "answer in at most 3 sentences", `max_tokens`) usually cuts latency more than any other optimisation.
::::
