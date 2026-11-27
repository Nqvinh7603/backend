---
title: "The LLM bill went from 1,200 USD to 9,800 USD in a month and nobody can name the endpoint. How do you investigate and prevent it next time?"
level: senior
access: pro
order: 270
tags: [llm, cost, observability, incident]
posts: [observability-cho-llm-call]
related: [llm-call-what-to-measure, llm-prompt-content-logging-pii, prompt-regression-ci-gate-and-model-alias]
---

## Short answer

I break tokens down by feature, model and prompt version, and look at the distribution of input tokens per request, not just the total. The usual cause is context bloat: the whole conversation history stuffed into every turn, RAG fetching too many chunks, an agent looping on tools. To prevent it: a token metric labelled with `feature` and `prompt_version`, a daily budget alert, and traces with tokens per span.

## Deep dive

### Investigation order

1. Input and output tokens by feature × model, converted to money: the growing feature shows up immediately.
2. p50/p95 input tokens per request for that feature: did the total grow from more requests or bigger ones?
3. Chat turns per request: an agent looping on tools makes tokens grow roughly quadratically with turns, because each turn resends the conversation.
4. Compare by `prompt_version`: does the jump line up with a prompt change?
5. Cache-read share of input tokens: does prompt caching still hit after the start of the prompt changed?

### How to measure

Spring AI already emits `gen_ai.client.token.usage`; add a `CallAdvisor` wrapping the advisor chain to attach `feature` and `prompt_version` from the advisor context:

```java
meters.counter("llm.tokens", tags.and("type", "input")).increment(u.getPromptTokens());
meters.counter("llm.tokens", tags.and("type", "output")).increment(u.getCompletionTokens());
```

Measure input and output separately because they're priced differently; `getTotalTokens()` is useless for cost. Place the advisor outside the tool loop so usage is the cumulative total.

### Preventing it next time

- An alert like "feature X above 150% of its 7-day average" catches it faster than the end-of-month bill.
- Prompts switch through configuration so you can roll back in minutes.
- Cap tool calls and the length of history sent.

## Tips & follow-ups

- Mention cardinality: per-user cost doesn't go into a metric label but into a daily aggregate table, or comes from traces.
- Follow-up: "Where do you compute cost?" → store tokens, multiply by a price table in the dashboard; prices hard-coded in code go silently wrong.
- Give a concrete number: a 30-turn session sending 40,000 tokens because the whole history goes with every turn.
