---
title: "Why do chat apps use WebSocket instead of polling, and how do you avoid showing a resent message twice?"
level: mid
access: pro
order: 520
subtopic: classic-designs
tags: [chat, websocket, idempotency]
posts: [thiet-ke-he-thong-chat-discord]
related: [design-chat-system-discord, http-vs-websocket]
quiz:
  question: "On a flaky network a chat client resends a message because no ack came back. How do you keep it from showing twice?"
  options:
    - "The server compares message text and drops identical ones"
    - "The client attaches a `client_message_id`, the server dedups on it"
    - "Switch from WebSocket to polling so resends never happen"
    - "The client waits 30 seconds before resending to be sure"
  answer: 1
  why: "The client creates the `client_message_id` once and resends the same id, and the server dedups with a unique constraint. Comparing text would wrongly drop two intentionally identical messages like ok, ok."
  wrong:
    - "Text does not identify a send: a user typing `ok` twice means two real messages, and one would be lost."
    - "Polling still sends messages over HTTP; a lost response means a resend anyway. Changing transport does not remove duplicates."
    - "Waiting longer only delays the message. If it reached the server and the ack was lost, the resend is still a duplicate."
---

## Short answer

**Polling** makes clients ask constantly: most requests are empty and latency equals the poll interval. **WebSocket** keeps one two-way connection so the server **pushes instantly**; duplicates are stopped by a **`client_message_id`** the server **dedups**.

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Server
  C->>S: open WebSocket, keep it
  C->>S: send message, client_message_id abc
  S-->>C: ack lost
  C->>S: resend, same id abc
  S-->>C: dedup, return the existing message
```


**3 points to say:**

1. Polling wastes empty requests, WebSocket pushes.
2. WebSocket needs heartbeats, reconnects.
3. Dedup on `client_message_id`.

## 1. Why does chat pick WebSocket?

Like waiting for mail: polling is walking to the mailbox every 2 minutes; WebSocket is the postman ringing the bell.

10 million clients polling every 2 seconds is **5 million requests/s**, mostly empty. WebSocket just holds connections (~50–100K per node), but is **stateful**: it needs dedicated gateways, **heartbeats** (periodic pings), reconnects.

## 2. Stopping duplicates on a flaky network?

```text
client sends (client_message_id = "c-81f…") → ack lost → resends same id
server: UNIQUE (channel_id, client_message_id)
second time → returns the existing message, creates nothing
```

Comparing text is wrong: a user may deliberately send two identical messages. **Official ids and order come from the server**.

## 3. Fetching missed messages after reconnect?

Call `GET /channels/{id}/messages?after={last_id}` to catch up.

## Follow-up questions

- **Send via WebSocket or REST?** Many systems send via REST (easy retries, auth) and receive via WebSocket.
- **"Ghost" connections?** Heartbeats and timeouts detect and clean them.
- **Trap:** "TCP guarantees no duplicates." A retry over a new connection still sends twice.
