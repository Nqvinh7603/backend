---
title: "An LLM feature has a 9-second p99: how do you bring latency down?"
level: senior
access: pro
order: 230
subtopic: llm-calls
tags: [llm, latency, streaming, prompt-caching]
posts: [chi-phi-va-do-tre-llm-api, goi-llm-tu-backend, tim-kiem-lai-full-text-vector-rerank]
related: [llm-streaming-sse-vs-async-job, prompt-caching-prefix-cache-miss, hybrid-search-and-reciprocal-rank-fusion, hybrid-search-postgres-or-elasticsearch]
quiz:
  question: "An LLM feature has a 9 s p99; most of the time goes into generating about 400 output tokens. The clearest lever?"
  options:
    - "Cut output tokens: shorter asks, a token limit, a compact schema"
    - "Turn on streaming to cut the total generation time"
    - "Add retries so slow requests are re-issued and finish sooner"
    - "Add server threads so the model generates tokens faster"
  answer: 0
  why: "Output tokens are generated one after another, so latency grows with their count. Streaming only brings the first words earlier; total time stays the same."
  wrong:
    - "Streaming only delivers the first words sooner; the 400 tokens still take just as long to generate."
    - "A retry has to generate the 400 tokens from scratch, so it only adds time and load."
    - "Tokens are generated on the provider's side. Your server threads just wait, and more of them change nothing."
---

## Short answer

**Latency ≈ time to first token + output tokens × time per token.** Output tokens **are generated one after another**, so **cutting output tokens** is the clearest lever.

```mermaid
flowchart TD
  A["High p99"] --> B["Split first token<br/>from generation time"]
  B -->|"slow generation"| C["Fewer output tokens, stream"]
  B -->|"slow first token"| D["Prompt cache,<br/>fewer input tokens"]
  C --> E["Still over 30 s?"]
  E -->|"yes"| F["Make it an async job"]
```

**3 points to say:**

1. Streaming only brings the first words sooner.
2. p99 is often a few very long outputs.
3. Tasks over 30 seconds go async.

## 1. What levers are there?

Like a dictation: the reader speaks word by word, so a longer text takes longer; to be quick, the text must be short. 1,000 tokens at 50 tokens/second is 20 seconds.

| Lever | Reduces |
|---|---|
| Ask for short answers, cap tokens | generation time |
| Prompt caching, fewer input tokens | time to first token |
| Streaming | perceived wait, not the total |
| Smaller model | faster per token, measure quality |

## 2. How do you measure properly?

- Separate time to first token from generation time.
- Look at p99 by output token count and number of tool rounds.

## 3. Still too slow?

Move it to an async job: return a job ID at once, and the client polls or gets notified when done.

## Follow-up questions

- **How do tool rounds affect it?** Each round adds another time-to-first-token and generation time.
- **Can you parallelize?** Independent calls yes, dependent steps no.
- **Trap:** "Turning on streaming lowers p99." The total stays the same; only the first words arrive sooner.
