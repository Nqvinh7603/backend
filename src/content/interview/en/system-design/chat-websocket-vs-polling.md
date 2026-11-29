---
title: "Why do chat apps use WebSocket instead of polling, and how do you avoid showing a resent message twice?"
level: mid
access: pro
order: 530
subtopic: classic-designs
tags: [chat, websocket, idempotency]
posts: [thiet-ke-he-thong-chat-discord]
related: [design-chat-system-discord]
---

## Short answer

**Polling** makes the client ask constantly: most requests come back empty, and latency equals the poll interval. **WebSocket** keeps one long-lived two-way connection, so the server **pushes messages immediately** (tens of ms) with a few bytes of overhead per message. To avoid duplicates on resend, the client generates a **`client_message_id`** (nonce) per message and the server **deduplicates** on it.

## 1. How do the delivery options compare?

| | Short polling | Long polling | SSE | WebSocket |
|---|---|---|---|---|
| Direction | Client asks | Client asks, server holds | Server → client | Both ways |
| Latency | The interval | Low | Low | Low |
| Cost | Many empty requests | One request per message | One connection | One connection |
| Fits | Rarely-changing dashboards | Fallback | Notifications, live feeds | Chat, games, presence |

## 2. How big is the gap at scale?

- 10 million clients polling every 2 seconds = **5 million requests/s**, mostly empty.
- WebSocket: just hold connections (one gateway node holds ~**50–100K**) and send when there's a message.
- The cost: WebSocket is **stateful**: a dedicated gateway, a load balancer that supports long connections, heartbeats, reconnect/resume.

## 3. Preventing duplicates on a flaky network?

```text
client sends (client_message_id = "c-81f…") → ack lost → resends
server: UNIQUE (channel_id, client_message_id)
2nd time → return the existing message, don't create a new one
```

- The client uses that id to **replace its "sending" message** with the confirmed one.
- The official id and ordering (Snowflake) are **assigned by the server**.

## 4. Catching up after a reconnect?

`GET /channels/{id}/messages?after={last_id}` to fetch what was missed.

## Summary

- Polling wastes empty requests and lags by the interval; WebSocket pushes immediately.
- SSE is a lighter option when you only need server → client.
- WebSocket is stateful: gateway, heartbeats, reconnects.
- Dedup on `client_message_id`; ids and order come from the server.

## Follow-up questions

- **Send over WebSocket or REST?** Many systems send over REST (easy retries, rate limiting, auth) and only receive over WebSocket.
- **"Ghost" connections behind NAT/proxies?** Heartbeats and timeouts to detect and clean them up.
- **Trap:** "TCP guarantees no duplicates." Only within one connection; an application-level retry over a new connection can still send twice.

::::deep[Storing dedup keys and when they expire]
Two options: a **unique constraint** on `(channel_id, client_message_id)` in the messages table (durable, but the index lives forever), or a **dedup cache** for a few minutes in Redis (`SET key NX EX 300`), since retries only happen in a short window after sending. On a duplicate, return the exact message already created (same server id) so the client merges the two copies into one.
::::
