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

Stream over SSE when someone reads along and it finishes in under about 30 seconds. For longer tasks, or JSON that is only usable once complete, run an async job.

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

## 1. Choose a synchronous call, SSE or an async job

Classifying a ticket produces a few words, so a synchronous call is enough. A chat box is different: the answer is long and someone is watching the screen, so stream it and let them read from the first words on.

For reading an 80-page contract and producing JSON, streaming gains nothing, since nobody can use half a JSON object. Return `202` with a job ID, and let the client poll or receive a webhook. The price is a table of job states and something to clean up stuck jobs, so don't do it for work that takes three seconds.

## 2. Handle provider errors in the middle of a stream

The server sent `HTTP 200` when the stream began, so it can't switch to a 500 if the provider fails midway. The client only sees the text stop. That leaves three things for you to handle:

- Set a timeout for silence between two chunks.
- Check the stop reason, and send a separate error event inside the stream.
- Turn off buffering in Nginx (`proxy_buffering off`), or the client may get everything at once at the end.

## 3. Save cut-off answers as `TRUNCATED`

Collect the chunks on the server. Save a finished stream as `COMPLETE` and a cut-off one as `TRUNCATED`. When users reload the page, they see what they had read, with a button to regenerate.

## Follow-up questions

- **Can you retry automatically midway?** It's hard, because a new generation words things differently and won't join the half already sent. Let the user regenerate.
- **Why not WebSocket?** Only the server sends here, and SSE over plain HTTP covers that.
- **Trap:** A client that only checks the status code. A cut-off answer is still 200, so it gets shown and saved as if it were complete.
