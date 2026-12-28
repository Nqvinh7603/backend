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

With HTTP, the server only answers when the client asks. WebSocket starts as an HTTP request asking to upgrade, the server replies `101`, and that TCP connection stays open so either side can send at any time.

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

## 1. WebSocket lets the server send without being asked

In a support chat, the agent has just replied but the customer's browser hasn't sent any request. Over HTTP the server has nothing to respond to, so the message waits until the customer's next request. Over WebSocket the connection is already open and the server sends it right away.

In exchange, messages over WebSocket can't be cached and carry no status codes. Leave product lists and order forms on HTTP. Choose WebSocket when both sides send often, as in chat or games.

## 2. The WebSocket handshake: `Upgrade`, then `101`

```http
GET /chat HTTP/1.1
Upgrade: websocket
Connection: Upgrade
HTTP/1.1 101 Switching Protocols
```

The first three lines are the request and the last is the response, with the `Sec-WebSocket-*` headers left out. After `101`, the same TCP connection carries only frames: text, binary, ping, pong, close.

## 3. Holding thousands of WebSocket connections across nodes

The customer is connected to node 1 and the agent to node 2, so node 2 has no connection to the customer to send on. Nodes pass messages to each other through pub/sub, usually Redis.

Load balancers cut connections that stay silent too long, so send pings regularly. On every deploy an old node shuts down and all its clients drop together. Have each client wait a random time before reconnecting, so the new node doesn't get them all in one second.

## Follow-up questions

- **How do you authenticate a WebSocket?** At the handshake, with a session cookie or a short-lived token.
- **Why check `Origin`?** So a foreign page can't open a WebSocket using the user's cookie.
- **Trap:** Moving all of REST to WebSocket for speed costs you caching and status codes, and you have to write the code that matches responses to requests.
