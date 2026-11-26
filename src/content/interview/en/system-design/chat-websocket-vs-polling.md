---
title: "Why do chat apps use WebSocket instead of polling, and how do you avoid showing a resent message twice?"
level: mid
access: pro
order: 190
tags: [chat, websocket, idempotency]
posts: [thiet-ke-he-thong-chat-discord]
related: [design-chat-system-discord]
---

## Short answer

Polling makes clients ask constantly: most requests return nothing, latency equals the polling interval, and it wastes connections and battery. WebSocket keeps one long-lived bidirectional connection, so the server pushes a message as soon as it exists (tens of ms) with only a few bytes of overhead per message. To avoid duplicates on resend, the client generates a `client_message_id` (nonce) per message and the server dedups on it; the client also uses it to replace the "sending" bubble with the confirmed message.

## Deep dive

| | Short polling | Long polling | SSE | WebSocket |
|---|---|---|---|---|
| Direction | Client asks | Client asks, server holds | Server → client | Bidirectional |
| Latency | Polling interval | Low | Low | Low |
| Cost | Many empty requests | One request per message | One connection | One connection |
| Fits | Rarely changing dashboards | Fallback | Notifications, live feeds | Chat, games, presence |

Example: 10 million clients polling every 2 seconds is 5 million requests/s, mostly empty; with WebSocket you just hold connections (one gateway node holds ~50–100K) and send when there's a message. The price is statefulness: a dedicated gateway, a load balancer that supports long connections, heartbeats to detect dead connections, and reconnect/resume.

Deduplication on flaky networks: the client sends, gets no ack, and resends. The server stores `(channel_id, client_message_id)` with a unique constraint or a dedup cache for a few minutes; the second attempt returns the already-created message instead of creating another. The official order and id (Snowflake) are assigned by the server.

After reconnecting, the client backfills missed messages with `GET /channels/{id}/messages?after={last_id}`.

## Tips & follow-ups

- Follow-up: "Do you send messages over WebSocket or REST?" Many systems send over REST (easy retries, rate limiting, auth) and only receive over WebSocket.
- Good signal: mention SSE as a lighter option when you only need one direction.
- Mention heartbeats and timeouts to clean up "ghost" connections behind NATs/proxies.
- **Common misconception:** TCP guarantees no duplicates. Only within one connection; an application-level retry over a new connection can still send twice.
