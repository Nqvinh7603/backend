---
title: "How do polling, long polling, SSE and WebSocket differ, and how do you push realtime updates to a huge audience?"
level: junior
access: pro
order: 40
tags: [websocket, sse, realtime]
posts: [giao-tiep-realtime-va-message-broker]
related: [why-message-broker, queue-vs-pubsub-push-pull]
---

## Short answer

Polling: the client asks periodically; simple, but wasteful and delayed by the interval. Long polling: the server holds the request until data arrives or it times out. SSE: one one-way HTTP connection server → client with built-in reconnect, good for feeds/notifications. WebSocket: a two-way full-duplex channel, good for chat, games, trading. When pushing to a huge audience, the hard part is not the protocol but fan-out and holding hundreds of thousands of connections.

## Deep dive

| | Polling | Long polling | SSE | WebSocket |
|---|---|---|---|---|
| Direction | Client asks | Client asks | Server → client | Both ways |
| Latency | Poll interval | Near realtime | Realtime | Realtime |
| Infrastructure | Plain HTTP | Plain HTTP | HTTP, proxy friendly | Needs proxies that support Upgrade |
| Reconnect | Not needed | DIY | Built in (`Last-Event-ID`) | DIY |

Choose SSE when only the server pushes (stock prices, notifications, job progress): it is plain HTTP, easy through load balancers, and resumable. Choose WebSocket when the client also sends continuously.

### Pushing an order book to hundreds of thousands of viewers

- A connection gateway (Netty, Spring WebFlux) separate from business services; each node holds roughly 50K–100K connections depending on RAM and update rate.
- Updates flow through a broker (Kafka or Redis Pub/Sub); each gateway subscribes per symbol and fans out to its own clients.
- Batch and throttle: send a snapshot/diff every 100–250 ms rather than every change; for slow clients drop stale versions (conflation) instead of queueing forever.
- Operations: raise file descriptor limits, heartbeat/ping to reap dead connections, sticky or L4 load balancing, and drain gradually on deploy so millions of clients do not reconnect at once (add reconnect jitter).

## Tips & follow-ups

- Follow-up: what matters when scaling WebSocket to a million connections? Memory per connection, cross-node fan-out, reconnect storms.
- Senior point: separate "holding connections" from "business logic" so they scale independently.
- **Common misconception:** WebSocket is always better than SSE. For one-way streams SSE is simpler and friendlier to infrastructure.
