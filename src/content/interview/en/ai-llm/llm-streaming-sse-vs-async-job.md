---
title: "When do you stream an LLM answer over SSE, and when do you make it an async job?"
level: mid
access: pro
order: 210
subtopic: llm-calls
tags: [llm, streaming, sse, async-job]
posts: [goi-llm-tu-backend, rest-api-async-job-va-idempotency-key]
related: [llm-call-timeout-retry-deadline, llm-reduce-latency-p99]
quiz:
  question: "You stream an LLM answer over SSE. The provider fails midway. What does the client see, and what do you need?"
  options:
    - "HTTP 500, so the client just checks the response status code as usual"
    - "Status is already 200; add an inter-chunk timeout and check the stop reason"
    - "Nothing, because SSE retries the missing part from the provider"
    - "HTTP 504 from Nginx, because Nginx always buffers the whole stream"
  answer: 1
  why: "The 200 header went out before the failure, so a cut-off answer is still HTTP 200; you need an inter-chunk timeout, a stop-reason check, and to save the cut-off state. Nginx must also disable buffering for streaming to work."
  wrong:
    - "The 200 status line was sent when the stream started and cannot be changed to 500 afterwards."
    - "SSE only has the browser reconnecting to your server; nobody replays what the provider never generated."
    - "Nginx buffers by default but that can be turned off, and once the stream is running the status sent is still 200."
---

## Short answer

**Stream over SSE** when users **read the text as it arrives** and the whole call finishes **under ~30 seconds**; use **an async job** for long tasks or when you need **a complete result**. Short output: call **synchronously**.

```mermaid
flowchart TD
  Q["Short output?"] -->|"yes"| S["Synchronous call"]
  Q -->|"no"| R["Read progressively,<br/>under ~30 s?"]
  R -->|"yes"| E["Stream via SSE"]
  R -->|"no: JSON, batch"| J["Async job:<br/>202 + poll, webhook"]
```

**3 points to say:**

1. Streaming doesn't cut total time.
2. A failure midway is still HTTP 200.
3. Store truncated answers too.

## 1. How do the three compare?

Like getting news: a phone call telling you bit by bit (stream), a letter you wait on (job), or one short text message (sync).

| Approach | Fits |
|---|---|
| Synchronous | short output, a few seconds |
| SSE stream | text read as it arrives, under ~30 seconds |
| Async job | long tasks, complete JSON, batch work |

## 2. What are the streaming traps?

- The 200 header is sent before any error, so a cut-off answer is still HTTP 200.
- You need a timeout for silences between chunks and a check of the stop reason.
- Nginx must disable buffering (`proxy_buffering off`), or the client gets one lump at the end.

## 3. How do you store history when streaming?

Collect chunks on the server and save when the stream ends **or is cut off**, with a `COMPLETE` or `TRUNCATED` status.

## Follow-up questions

- **Can you retry midway?** Hard, since half the answer is already sent; usually let the user regenerate.
- **SSE vs WebSocket?** SSE is one-way server → client, simple, enough for streaming answers.
- **Trap:** "If the stream fails, the client gets a 500." The 200 header already went out; report errors inside the data stream.
