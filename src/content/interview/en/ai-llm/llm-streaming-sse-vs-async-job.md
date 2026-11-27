---
title: "When do you stream an LLM answer over SSE, and when do you make it an async job?"
level: mid
access: free
order: 20
tags: [llm, streaming, sse, async-job]
posts: [goi-llm-tu-backend, rest-api-async-job-va-idempotency-key]
related: [llm-call-timeout-retry-deadline, llm-reduce-latency-p99]
---

## Short answer

Stream over Server-Sent Events when the user reads the text as it arrives and the whole call finishes in under about 30 s (chat). Use an async job (return `202` with an id, the client polls or gets a webhook) when the task takes longer, when you need the complete result before using it (JSON), or for bulk work. A synchronous call without streaming only suits short output.

## Deep dive

| | Synchronous | SSE stream | Async job |
| --- | --- | --- | --- |
| Fits | short classification, extraction | chat, long text for a reader | long documents, batch, > 30 s |
| Time to first word | equals total time | early | not applicable |
| Retrying on error | easy | hard: half a sentence is already out | easy, with an idempotency key |
| Proxy issues | read timeout | read timeout, buffering | none |

- Streaming doesn't reduce total time, only the time to the first word.
- An error can arrive after HTTP 200 as an error event in the stream; you need a timeout between chunks (Reactor `timeout(Duration)`) and an interruption message.
- Nginx defaults to `proxy_read_timeout 60s` and buffers responses; SSE needs `proxy_buffering off`.

## Tips & follow-ups

- Follow-up: "How do you store history when streaming?" → collect chunks on the server, write when the stream ends or breaks, and mark the status.
- Bonus points: a user reloading the page mid-stream triggers a new call and pays again; a job doesn't.
