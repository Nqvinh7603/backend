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

The chat API pushes text to the client piece by piece over SSE. In front of the GPUs sit a token limit per plan and a queue that serves paid plans first.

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
3. Per-plan queues protect the GPUs under overload.

## 1. Streaming the answer over SSE

The model needs 10–20 seconds to generate 500 tokens. If you wait for all of them, the user stares at an empty screen the whole time. Push each piece over SSE and they start reading after about 1 second, even though the total time is the same.

The price is a connection held open for 10–20 seconds per answer. Use virtual threads or WebFlux so thousands of waiting connections don't use up the server's threads.

## 2. Estimating 25 billion tokens a day

Say one turn has 2,000 tokens in, history included, and 500 out. A million users with 10 turns a day make 10 million turns, or 25 billion tokens. That number sets the bill, so the limit should also count input and output tokens per minute for each plan.

There are three ways to bring it down:

- Summarise long history before sending it back to the model.
- Turn on prompt caching for the system prompt.
- Route easy questions to a small model.

## 3. A bounded queue for GPU overload

An endless queue only makes everyone wait until they time out. Put a bound on it and return `429` with `Retry-After` when it is full. Paid plans are taken first, and the free plan can move to a cheaper model. If the model provider fails, switch to a backup; see [handling provider outages](https://steelreed.com/en/interview/ai-llm/llm-provider-outage-fallback/).

## Follow-up questions

- **The user closes the tab mid-answer?** Cancel the model call right away, or you keep paying for tokens nobody reads.
- **When do you save messages?** Save the question on arrival and the answer when the stream ends or is cut.
- **Trap:** If you limit only the number of requests, a 100k-token prompt passes as easily as a "hello", yet it uses as many tokens as 40 of the turns above.
