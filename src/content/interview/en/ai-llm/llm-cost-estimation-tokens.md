---
title: "How do you estimate the cost of a feature that uses an LLM?"
level: mid
access: free
order: 40
tags: [llm, token, cost, estimation]
posts: [chi-phi-va-do-tre-llm-api, uoc-luong-back-of-the-envelope]
related: [prompt-caching-prefix-cache-miss, llm-reduce-latency-p99]
---

## Short answer

Cost = input tokens × input price + output tokens × output price, times the number of tasks per day. Measure tokens with the token-counting API or the `usage` field in responses, not from character counts. Count per **completed task**: include retries, tool-call rounds and re-calls when the output fails a check.

## Deep dive

Example: a chatbot attaches 20,000 tokens of documents, 50,000 questions/day → 1 billion input tokens/day. At an assumed 3 USD per million tokens, that's 3,000 USD/day for input alone.

- Input tokens include the system prompt, tool definitions, RAG documents, conversation history and the question. History grows with every turn.
- Output tokens usually cost several times more than input tokens (4–8× at the major providers, November 2026) and drive latency.
- Every tool-call round resends the full context.
- Vietnamese often takes more tokens than English for the same content; switching models can switch tokenizers.

Levers in order: prompt caching, batch for non-urgent work, fewer input and output tokens, and only then a smaller model with quality measured.

## Tips & follow-ups

- Follow-up: "How do you stop one user from burning the bill?" → a token budget per user or tenant, checked before the call (Redis `INCRBY` per day).
- Bonus points: keep prices in configuration because price lists change every few months.
