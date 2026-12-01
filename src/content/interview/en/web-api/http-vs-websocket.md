---
title: "How do HTTP and WebSocket differ, and when should you use WebSocket?"
level: junior
access: free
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
---

## Short answer

**HTTP** is **request–response**: the client asks, the server answers, and the server cannot send on its own. **WebSocket** asks to **upgrade** from an HTTP request, the server replies **`101 Switching Protocols`**, and the same TCP connection becomes a **long-lived two-way channel**.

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

1. HTTP: **the client always speaks first**, each request stands alone, and **caches/CDNs** work.
2. WebSocket: a **`101`** handshake, then **full-duplex** on the same TCP connection with 2–14 byte frame headers; fits chat, games, collaborative editing.
3. If only the server pushes, use **SSE**; WebSocket's operational cost is **pub/sub between nodes**, pings, reconnects.

## 1. Where do the two protocols differ?

| Criterion | HTTP | WebSocket |
|---|---|---|
| Who speaks first | Always the client | Both, after the handshake |
| State | Each request independent (stateless) | A long-held connection (stateful) |
| Cost per message | Headers of hundreds of bytes to a few KB | A 2–14 byte frame header |
| Caching, CDN | Usable | No |
| Ports | 80/443 | Also 80/443 (`ws://`, `wss://`) |

## 2. What does the handshake look like?

```http
GET /chat HTTP/1.1
Upgrade: websocket
Connection: Upgrade
Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==

HTTP/1.1 101 Switching Protocols
Upgrade: websocket
Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK+xOo=
```

After that there are no more requests/responses, only **frames**: text, binary, ping/pong, close.

## 3. When do you use which?

- **HTTP**: CRUD, forms, loading pages and static files, anything that benefits from caching.
- **WebSocket**: chat, multiplayer games, constantly updating prices combined with user actions, live driver location.
- **Server push only** (notifications, an LLM streaming its answer): **SSE** is simpler than WebSocket.

## 4. What operational trouble do long-lived connections bring?

- **Scaling**: each node holds tens of thousands of connections; a message for a user on another node must go through **pub/sub** (Redis, Kafka).
- **Load balancers** must support Upgrade and have an **idle timeout** (AWS ALB defaults to 60 seconds) → send periodic **pings**.
- **Deploys**: connections are cut en masse → clients **reconnect with jitter**.

## Follow-up questions

- **How do you authenticate a WebSocket?** At the handshake: a session cookie or a short-lived token; the browser WebSocket API **can't set arbitrary headers**, so avoid long-lived tokens in the query string (they leak into logs).
- **Why check `Origin`?** To stop a foreign page opening a WebSocket with the user's cookies (cross-site WebSocket hijacking).
- **Trap:** "WebSocket is faster, so replace REST with it." You lose caching, status codes and familiar tooling, and have to rebuild request–response on top of one channel.

::::deep[Why client-to-server frames must be masked]
Every frame from client to server is XORed with a random 4-byte key (which is why client headers are 4 bytes longer). The point isn't encryption but preventing **cache poisoning** in old intermediary proxies: an attacker can't craft a byte stream that looks like a valid HTTP request and trick a proxy into caching it. Confidentiality is still TLS's job (`wss://`).
::::
