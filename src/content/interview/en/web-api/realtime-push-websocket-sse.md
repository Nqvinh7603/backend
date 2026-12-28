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
    - "Each viewer sends 10 requests a second, mostly with nothing new. Server load multiplies with the audience."
    - "Unary means the server only answers when asked; it cannot push. Browsers also need gRPC-Web on top."
---

## Short answer

Polling asks at intervals, long polling holds the request until there's news. SSE lets the server push one way, WebSocket works both ways. With a big audience, the hard part is holding connections and fanning out.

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

## 1. Polling every 5 seconds with 100,000 viewers

A score page has 100,000 viewers and each page asks again every 5 seconds, so the server gets 20,000 requests per second. Nearly every answer is "nothing new", and viewers can still be up to 5 seconds behind.

Long polling cuts that waste: the server holds the request, answers when there is news, and the client sends the next one. If data tens of seconds old is fine, plain polling is enough and the easiest to build.

## 2. SSE for scores, WebSocket for chat

Score viewers send nothing up, so choose SSE. It is an HTTP response that stays open while the server keeps writing events. After a network drop the browser reconnects by itself and sends `Last-Event-ID`, so a server that still has the old events can resend what was missed.

In chat or games the client sends constantly. That is when you need WebSocket.

## 3. Gateways and a broker for hundreds of thousands of connections

- Gateways only hold connections and run apart from business services.
- Services publish to Kafka or Redis Pub/Sub. Every gateway receives all updates and passes them to its own clients.
- Batch updates every 100 to 250 ms; for slow clients, drop old versions and send the latest.
- Deploy one gateway at a time, and have clients wait a random time before reconnecting.

## Follow-up questions

- **What limits SSE on HTTP/1.1?** Browsers open only about 6 connections per domain, so several tabs use them up. HTTP/2 doesn't have this limit.
- **Why separate gateways?** So you can deploy business code without dropping connections.
- **Trap:** Choosing WebSocket for a one-way stream means writing the reconnect and resume logic that SSE already supports.
