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

Polling makes the client keep asking the server, and most of the time there is nothing new. WebSocket keeps one two-way connection open, so the server pushes messages at once. A resent message carries the same `client_message_id`, so the server recognizes it and doesn't create a second one.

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

## 1. WebSocket removes the millions of empty requests polling makes

Someone leaves a chat screen open and nobody writes. With polling, the client still asks the server every 2 seconds. With 10 million people like that, the server takes 5 million requests per second, nearly all empty, and a new message can still arrive 2 seconds late.

WebSocket opens one connection and keeps it, and the server pushes when there is a message. In return, the server has to remember who is connected to which node. One node holds about 50–100 thousand connections, so you need a separate gateway cluster, heartbeats (periodic pings) and clients that reconnect by themselves.

## 2. Stopping duplicate messages with `client_message_id`

```text
client sends (client_message_id = "c-81f…") → ack lost → resends same id
server: UNIQUE (channel_id, client_message_id)
second time → returns the existing message, creates nothing
```

Without an ack the client can't tell whether the message arrived, so it has to resend. The id is created once, when the user presses send, and stays the same on every retry. Comparing text doesn't work, because a user who types "ok" twice means two real messages. The official id and the message order still come from the server.

## 3. Fetching missed messages after a reconnect

Once reconnected, the client calls `GET /channels/{id}/messages?after={last_id}` with the id of the last message it has, to get whatever arrived while it was offline.

## Follow-up questions

- **Send over WebSocket or REST?** Many systems send over REST because retries and auth are easier, and only receive over WebSocket.
- **What about a dead connection the server hasn't noticed?** When no heartbeat arrives in time, the server closes it and cleans up.
- **Trap:** TCP only removes duplicate packets within one connection. A client that reconnects and resends still reaches the server twice, so dedup belongs in the application.
