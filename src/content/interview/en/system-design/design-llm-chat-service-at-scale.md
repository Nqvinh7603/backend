---
status: hidden
title: "Design an AI chat service (ChatGPT-style) for 1 million users: streaming, token limits and GPU cost?"
level: senior
access: pro
order: 670
subtopic: deep-designs
tags: [llm, streaming, sse, rate-limiting, cost]
related: [llm-streaming-sse-vs-async-job, llm-cost-estimation-tokens, llm-provider-outage-fallback]
quiz:
  question: "An AI chat service limits users to 60 requests a minute, yet the GPU bill spikes because a few users send 100k-token prompts. What do you fix?"
  options:
    - "Cut everyone to 10 requests a minute"
    - "Raise the timeout so long requests can finish"
    - "Limit tokens (in + out) per minute, per plan"
    - "Cache every answer by prompt text"
  answer: 2
  why: "Cost scales with tokens, not with request count. Counting input and output tokens per plan limits exactly what costs money; fewer requests still lets giant prompts through, and a cache rarely hits because prompts differ."
  wrong:
    - "Ten 100k-token requests are still a million tokens a minute, while normal users get squeezed for nothing."
    - "A longer timeout lets the huge requests run to the end, which burns more GPU, not less."
    - "100k-token prompts almost never match word for word, so the cache rarely hits."
---

## Short answer

**Stream over SSE** (the server pushes text piece by piece) so the first words appear in ~1 second. In front of the GPUs sit **token-based limits** and **per-plan queues**.

```mermaid
flowchart TD
  C["Client"] -->|"SSE"| G["Chat API"]
  G --> L["Token limit per plan"]
  L --> Q["Queue, paid plans first"]
  Q --> M["Model: GPUs or provider"]
  G --> D["DB: conversations, tokens used"]
```

**3 points to say:**

1. Stream so the first words show early.
2. Limit by tokens, not by requests.
3. Per-plan queues shield scarce GPUs.

## 1. Why stream?

Like a storyteller speaking sentence by sentence instead of going silent for 30 seconds and then reading it all. A 500-token answer takes 10–20 seconds; streamed, the first word appears in ~1 second. SSE connections stay open long, so use virtual threads or WebFlux instead of tying up classic threads.

## 2. How is cost estimated?

| Measure | Example |
| --- | --- |
| Tokens per turn | 2,000 in + 500 out |
| Turns per day | 1 million users × 10 = 10 million |
| Tokens per day | ~25 billion: the number that sets the bill |

Cut it: trim long history (summarise), **prompt caching** for the system part, a small model for easy questions.

## 3. GPUs overloaded?

- Bounded queue; when full, return `429` with a retry time.
- Paid plans first; the free plan can fall back to a cheaper model.
- Provider errors: switch to a backup, see [provider outages](https://steelreed.com/en/interview/ai-llm/llm-provider-outage-fallback/).

## Follow-up questions

- **The user closes the tab mid-answer?** Cancel the model call so you don't pay for unused tokens.
- **When to save messages?** Save the question at once, the answer when the stream ends or is cut.
- **Trap:** "Limiting requests is enough." One 100k-token prompt costs as much as hundreds of normal requests.
