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

The wait is the time to the first token, plus output tokens × time per token. Output tokens come out one at a time, so getting the model to write less is the clearest lever.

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

## 1. Generation time grows with output tokens

Say the model produces 50 tokens per second and the answer is 400 tokens long. Writing alone takes 400 / 50 = 8 seconds, and the other second is the wait for the first token. Cut the answer to 150 tokens and writing takes 3 seconds, 4 in total, with no change of model or infrastructure.

Say it in the prompt, "at most 5 sentences", or return JSON with a compact schema. Keep the token limit as a safety net, because an answer that hits it is cut off mid-sentence.

## 2. Break down p99 by output tokens and tool rounds

Record time to first token and generation time separately, then sort the slow requests by output tokens and tool rounds. The slowest group is usually a few very long answers, or an agent running many rounds, each waiting for its first token all over again.

If the first token is the slow part, use prompt caching and send fewer input tokens. A smaller model usually generates faster too, but you have to measure quality again.

## 3. Stream the answer or use an async job

If users need the long text, stream it: they see words after 1 second instead of 9, though the total is the same. Anything still over 30 seconds should return a job ID at once, run in the background and notify when it is done.

## Follow-up questions

- **Can calls run in parallel?** Independent ones can. A step that needs the previous result still has to wait.
- **What about retrying slow requests?** The new call generates again from the first token, so it usually takes even longer.
- **Trap:** Turning on streaming and reporting a lower p99. Measured to the last token it is still 9 seconds; only the first words come sooner.
