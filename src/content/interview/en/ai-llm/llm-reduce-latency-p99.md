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

Latency ≈ time to first token + output tokens × time per token. Output tokens are generated one after another, so cutting them is the clearest lever (ask for brevity, a token limit, a lean schema). Then: stream so the first word arrives early, cache the prompt to cut time to first token on long prompts, send fewer input tokens, and use a smaller model for narrow tasks if quality still passes.

## Deep dive

| Lever | Effect | Cost |
| --- | --- | --- |
| Fewer output tokens | close to linear: 1,000 tokens at 50 tokens/s is 20 s | may drop content |
| Streaming | first word early, total unchanged | hard to retry mid-way |
| Prompt caching | lower time to first token on a long prefix | the prefix must stay stable |
| Fewer input tokens | fewer RAG chunks, summarised history | lost context |
| Smaller model | faster per token | quality must be measured |
| Parallelising | split the document, call in parallel | uses up rate limit |

- Measure correctly: separate time to first token from generation time; p99 is often a few requests with very long output.
- Tool-call rounds add up: each round is another model call; reduce the rounds or run tools in parallel.
- Tasks over 30 s: don't force them down, make them async jobs.

## Tips & follow-ups

- Follow-up: "You switch to a smaller model for speed: how do you check quality?" → a golden test set run on both models, compare scores before switching.
- Bonus points: separate perceived latency (time to first word) from total time.
