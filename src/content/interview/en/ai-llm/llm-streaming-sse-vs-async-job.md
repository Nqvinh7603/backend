---
title: "When do you stream an LLM answer over SSE, and when do you make it an async job?"
level: mid
access: free
order: 210
subtopic: llm-calls
tags: [llm, streaming, sse, async-job]
posts: [goi-llm-tu-backend, rest-api-async-job-va-idempotency-key]
related: [llm-call-timeout-retry-deadline, llm-reduce-latency-p99]
---

## Short answer

**Stream over Server-Sent Events** when the user **reads the text as it arrives** and the whole call finishes in **under about 30 s** (chat). Use **an async job** (return `202` with an id, the client polls or gets a webhook) when the task is **longer**, when you need **the complete result** before using it (JSON), or for **batch processing**. **Synchronous without streaming** fits only short outputs.

## 1. How do the three compare?

| | Synchronous | SSE stream | Async job |
|---|---|---|---|
| Fits | Classification, short extraction | Chat, long text for a reader | Long documents, batch, > 30 s |
| Time to first word | The total time | Early | N/A |
| Retry on error | Easy | Hard: half a sentence already sent | Easy, with an idempotency key |
| Proxy issues | Read timeout | Read timeout, buffering | None |

**Streaming doesn't cut total time**, only time to the first word.

## 2. What are the streaming pitfalls?

- **Errors can arrive after HTTP 200**, as an error event in the stream.
- You need **an inter-chunk timeout** (Reactor `timeout(Duration)`) and an interruption message for the user.
- Nginx defaults to `proxy_read_timeout 60s` and **buffers responses**: SSE needs `proxy_buffering off`.

## 3. How do you save history while streaming?

- **Accumulate chunks on the server**.
- Write when the stream **ends or is cut**, marking the status (complete / interrupted).

## Summary

- Chat under 30 s: SSE.
- Long, needs complete JSON, batch: async job (202 + poll/webhook).
- Short: synchronous.
- Streaming: errors after 200, inter-chunk timeouts, no proxy buffering.

## Follow-up questions

- **The user reloads the page mid-stream?** That's a new call, paid again; an async job isn't.
- **Does streaming help perception?** Yes: the first words arrive early, so users tolerate a longer wait.
- **Trap:** "Streaming makes answers faster." Total time is unchanged; only the first words arrive sooner.

::::deep[Why async jobs survive page reloads]
With SSE the connection is tied to the browser tab: closing the tab or losing network loses the rest, and reopening usually triggers a new LLM call. An async job keeps state on the server under an id: any client asking again gets the same result, and the same idempotency key doesn't create a new job. You can combine them: the job runs in the background and streams progress over SSE from your own backend; if the connection drops, the client reconnects by job id.
::::
