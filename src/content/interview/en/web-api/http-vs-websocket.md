---
title: "How do HTTP and WebSocket differ, and when should you use WebSocket?"
level: junior
access: pro
order: 310
subtopic: protocols
tags: [websocket, http, realtime]
posts: [giao-tiep-realtime-va-message-broker, mang-may-tinh-cho-backend-tcp-dns-tls]
related: [realtime-push-websocket-sse, chat-websocket-vs-polling, http2-http3-vs-http1]
quiz:
  question: "How is a WebSocket connection established?"
  options:
    - "The browser opens a separate UDP connection next to HTTP"
    - "The server returns `200 OK` and closes TCP, then the client opens a new WebSocket"
    - "The client polls HTTP repeatedly and the browser merges it into a WebSocket"
    - "An HTTP request asks to `Upgrade`, the server answers `101 Switching Protocols`, and that TCP is reused"
  answer: 3
  why: "WebSocket starts with an HTTP handshake carrying `Upgrade`; after `101`, that same TCP connection becomes a long-lived two-way channel. There is no new connection and no UDP."
  wrong:
    - "WebSocket runs over TCP, on the very TCP connection of the HTTP upgrade request."
    - "The server answers `101`, not `200`, and TCP is not closed: it becomes the WebSocket channel."
    - "Polling is a different technique where each ask is a new request. WebSocket is one connection kept open both ways."
---

## Short answer

**HTTP** is **ask and answer**; the server can't send on its own. **WebSocket** upgrades from one HTTP request (**`101`**), and that connection becomes a **long-lived two-way channel**.

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Server
  C->>S: GET with Upgrade websocket header
  S->>C: 101 Switching Protocols
  C->>S: frame at any time
  S->>C: frame at any time
```


**3 points to say:**

1. HTTP: the client always speaks first.
2. WebSocket: two-way on the same TCP connection.
3. Server-to-client only: use SSE.

## 1. Where do they differ?

Like letters versus a phone call: letters go one at a time and wait for a reply; on the phone the line is open and either side can talk anytime.

| | HTTP | WebSocket |
|---|---|---|
| Who speaks first | Always the client | Both |
| Connection | Each request separate | Kept open |
| Cache, CDN | Usable | No |

## 2. What does the handshake look like?

```http
GET /chat HTTP/1.1
Upgrade: websocket
Connection: Upgrade
HTTP/1.1 101 Switching Protocols
```

After that there are only **frames** (text, binary, ping, close).

## 3. What's hard about long-lived connections?

- **Several nodes**: a message for a user on another node goes through **pub/sub** (Redis, Kafka).
- **Load balancers** cut silent connections, so send **pings** regularly.
- **Deploys** drop connections in bulk; clients must **reconnect with a random delay**.

## Follow-up questions

- **How do you authenticate a WebSocket?** At the handshake, with a session cookie or a short-lived token.
- **Why check `Origin`?** To stop a foreign page opening a WebSocket with the user's cookie.
- **Trap:** "WebSocket is faster, so replace all REST." You lose caching, status codes and familiar tools.
