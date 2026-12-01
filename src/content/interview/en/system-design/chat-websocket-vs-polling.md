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
---

## Short answer

**Polling** makes the client ask over and over: most requests come back empty and latency equals the poll interval. **WebSocket** keeps one two-way connection so the server **pushes messages instantly**; duplicates are stopped by a **`client_message_id`** the server **dedups** on.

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

1. **Polling** wastes empty requests and lags by one interval; **WebSocket** pushes instantly (tens of ms) with a few bytes of overhead per message.
2. WebSocket is **stateful**: it needs gateways holding connections, **heartbeats**, reconnects and catching up on missed messages.
3. Dedup: the client generates a **`client_message_id`**, the server **dedups** on it; **ids and order are assigned by the server**.

## 1. Why does chat pick WebSocket over polling?

Polling lags by the poll interval and wastes empty requests: 10 million clients asking every 2 seconds is **5 million requests/s**. WebSocket just holds connections (one gateway node holds ~**50–100K**) and pushes immediately, but it is **stateful**, so you need a dedicated gateway, heartbeats and reconnects. The full comparison is in [How do HTTP and WebSocket differ](/en/interview/web-api/http-vs-websocket/).

## 2. Preventing duplicates on a flaky network?

```text
client sends (client_message_id = "c-81f…") → ack lost → resends
server: UNIQUE (channel_id, client_message_id)
2nd time → return the existing message, don't create a new one
```

- The client uses that id to **replace its "sending" message** with the confirmed one.
- The official id and ordering (Snowflake) are **assigned by the server**.

## 3. Catching up after a reconnect?

`GET /channels/{id}/messages?after={last_id}` to fetch what was missed.

## Follow-up questions

- **Send over WebSocket or REST?** Many systems send over REST (easy retries, rate limiting, auth) and only receive over WebSocket.
- **"Ghost" connections behind NAT/proxies?** Heartbeats and timeouts to detect and clean them up.
- **Trap:** "TCP guarantees no duplicates." Only within one connection; an application-level retry over a new connection can still send twice.

::::deep[Storing dedup keys and when they expire]
Two options: a **unique constraint** on `(channel_id, client_message_id)` in the messages table (durable, but the index lives forever), or a **dedup cache** for a few minutes in Redis (`SET key NX EX 300`), since retries only happen in a short window after sending. On a duplicate, return the exact message already created (same server id) so the client merges the two copies into one.
::::
