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
  wrong:
    - "SSE and long polling also let the server push. WebSocket is only needed when the client must send continuously too."
    - "Each viewer fires 10 requests a second, mostly with nothing new. Server load multiplies with the audience."
    - "Unary means the server only answers when asked; it cannot push. Browsers also need gRPC-Web on top."
---

## Short answer

**Polling** asks periodically, **long polling** waits until there's news, **SSE** pushes **one way**, **WebSocket** goes **both ways**. At large scale the hard part is **holding connections and fanning out**.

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

1. Polling wastes requests.
2. SSE is one way, WebSocket two ways.
3. Separate gateways, fan out through a broker.

## 1. How do the four compare?

Like checking the post office: polling is running over every hour, long polling is waiting there until a letter comes, SSE is a newspaper subscription to your door, WebSocket is a two-way phone call.

| | Polling | Long polling | SSE | WebSocket |
|---|---|---|---|---|
| Direction | Client asks | Client asks | Server → client | Both ways |
| Delay | Per interval | Near instant | Instant | Instant |
| Auto reconnect | Not needed | DIY | Built in | DIY |

## 2. SSE or WebSocket?

- **SSE**: the server only pushes down (scores, notifications, a chatbot typing word by word). Plain HTTP, reconnects with `Last-Event-ID`.
- **WebSocket**: the client also sends constantly (chat, games).

## 3. Pushing to hundreds of thousands of viewers?

- **Gateways hold connections**, separate from business services.
- **Updates go through a broker** (Kafka, Redis Pub/Sub); each gateway fans out to its own clients.
- **Batch updates** every 100–250 ms; drop stale ones for slow clients.
- **Deploy gradually**; clients reconnect with a random delay.

## Follow-up questions

- **SSE limits on HTTP/1.1?** Browsers open only about 6 connections per domain; HTTP/2 removes the worry.
- **Why separate gateways?** "Holding connections" and "business logic" scale independently.
- **Trap:** "WebSocket always beats SSE." For one-way streams SSE is simpler.
