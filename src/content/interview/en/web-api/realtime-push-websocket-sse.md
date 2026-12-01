---
title: "How do polling, long polling, SSE and WebSocket differ, and how do you push realtime updates to a huge audience?"
level: junior
access: pro
order: 320
subtopic: protocols
tags: [websocket, sse, realtime]
posts: [giao-tiep-realtime-va-message-broker]
related: [why-message-broker, queue-vs-pubsub-push-pull, http-vs-websocket]
quiz:
  question: "A live score page: the server pushes one-way updates to viewers, and clients send nothing. What is the simplest choice?"
  options:
    - "WebSocket, because only WebSocket lets the server push data"
    - "Polling every 100 ms to get as close to real time as possible"
    - "One gRPC unary call from the browser per update"
    - "SSE: plain HTTP, auto-reconnect with `Last-Event-ID`"
  answer: 3
  why: "One-way push only needs SSE: it runs over normal HTTP, and the browser reconnects and resumes from `Last-Event-ID`. Save WebSocket for when clients also send continuously."
---

## Short answer

**Polling** asks periodically, **long polling** holds the request until data arrives, **SSE** pushes **one way** server → client, **WebSocket** is a **two-way** channel. Pushing to huge audiences is hard because of **fan-out and holding hundreds of thousands of connections**, not the protocol.

```mermaid
flowchart TD
  Q{"need realtime?"} -->|"tens of seconds OK"| P["polling"]
  Q -->|"yes"| D{"client sends constantly?"}
  D -->|"no, server pushes only"| S["SSE"]
  D -->|"yes"| W["WebSocket"]
  S --> F["at scale: fan-out<br/>via broker"]
  W --> F
```

**3 points to say:**

1. Polling is simple but wasteful; **long polling** is near-realtime and a fallback when proxies block long connections.
2. **SSE**: plain HTTP, auto-reconnect with `Last-Event-ID`; **WebSocket** when the client also sends constantly (chat, games).
3. At scale: **separate connection gateways**, **fan-out via a broker**, conflation; deploy with **gradual drain** and **jittered** reconnects.

## 1. How do the four compare?

| Aspect | Polling | Long polling | SSE | WebSocket |
|---|---|---|---|---|
| Direction | Client asks | Client asks | Server → client | Both ways |
| Latency | Poll interval | Near realtime | Realtime | Realtime |
| Infrastructure | Plain HTTP | Plain HTTP | HTTP, easy through proxies | Needs proxies that support Upgrade |
| Reconnect | Not needed | DIY | Built in (`Last-Event-ID`) | DIY |

## 2. SSE or WebSocket?

- **SSE**: when only the server pushes (stock prices, notifications, job progress). Plain HTTP, load-balancer friendly, resumable.
- **WebSocket**: when the client also **sends continuously**.

WebSocket starts with an HTTP `Upgrade` request and then keeps one two-way TCP connection. The handshake and the comparison with HTTP are in [How HTTP and WebSocket differ](/en/interview/web-api/http-vs-websocket/).

## 3. Pushing an order book to hundreds of thousands of viewers?

- **Connection gateways** (Netty, Spring WebFlux) separate from business services; each node holds about **50K–100K connections** depending on RAM and message rate.
- **Updates flow through a broker** (Kafka or Redis Pub/Sub); each gateway subscribes per symbol and fans out to its clients.
- **Coalesce and throttle**: a snapshot/diff every 100–250 ms instead of every change; for slow clients **drop stale versions** (conflation) instead of queuing forever.
- **Operations**: raise file-descriptor limits, ping to clear dead connections, sticky or L4 load balancing; on deploys **drain gradually**, with jittered reconnects to avoid a reconnect storm.

## Follow-up questions

- **What matters for a million WebSocket connections?** Memory per connection, fan-out between nodes, reconnect storms.
- **Why separate gateways?** "Holding connections" and "business logic" scale independently.
- **What limits SSE over HTTP/1.1?** Browsers open only about **6 connections per domain**, so several tabs run out; over HTTP/2 the streams share one connection.
- **Trap:** "WebSocket is always better than SSE." For one-way streams SSE is simpler and friendlier to infrastructure.

::::deep[Which real problem each approach fits]
| Approach | Good fit | Why |
|---|---|---|
| Polling every 10–30 s | Food-delivery order status, export progress | Few viewers, delay acceptable, no new infrastructure |
| Long polling | Fallback when a corporate proxy blocks long connections | Plain HTTP; time out every 20–30 s and ask again |
| SSE | An LLM chatbot streaming its answer, live scores, notifications | One-way, with `id:` to resume at the right place |
| WebSocket | Chat, multiplayer games, cursors in a shared document | The client sends upstream constantly with low latency |

Short polling with 100K users every 5 seconds is already **20K requests per second**, most of them answering "nothing new".
::::
