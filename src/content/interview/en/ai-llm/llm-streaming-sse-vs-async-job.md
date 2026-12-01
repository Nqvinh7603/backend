---
title: "When do you stream an LLM answer over SSE, and when do you make it an async job?"
level: mid
access: free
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
---

## Short answer

**Stream over SSE** when the user **reads the text as it arrives** and the whole call finishes in **under about 30 s**; use an **async job** when the task is long, needs **the complete result** (JSON) or is **batch work**. Short output: a plain **synchronous** call.

```mermaid
flowchart TD
  Q["Short output?"] -->|"yes"| S["Synchronous call"]
  Q -->|"no"| R["Read progressively,<br/>under ~30 s?"]
  R -->|"yes"| E["Stream via SSE"]
  R -->|"no: JSON, batch"| J["Async job:<br/>202 + poll, webhook"]
```

**3 points to say:**

1. **Streaming doesn't cut total time**, it only gets **the first words out early**; retrying mid-way is hard once half a sentence is sent.
2. Streaming traps: **errors arrive after HTTP 200**, you need a **timeout between chunks**, and Nginx needs `proxy_buffering off`.
3. **Collect chunks on the server**, save history when the stream ends **or is cut**, and mark its status.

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

## Follow-up questions

- **The user reloads the page mid-stream?** That's a new call, paid again; an async job isn't.
- **Does streaming help perception?** Yes: the first words arrive early, so users tolerate a longer wait.
- **Trap:** "Streaming makes answers faster." Total time is unchanged; only the first words arrive sooner.

::::deep[Why async jobs survive page reloads]
With SSE the connection is tied to the browser tab: closing the tab or losing network loses the rest, and reopening usually triggers a new LLM call. An async job keeps state on the server under an id: any client asking again gets the same result, and the same idempotency key doesn't create a new job. You can combine them: the job runs in the background and streams progress over SSE from your own backend; if the connection drops, the client reconnects by job id.
::::
