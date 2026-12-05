---
title: "Designing a Discord-style chat system: WebSocket gateways, message storage and fan-out for huge servers"
description: "A worked solution to the exercise 'design a messaging system like Discord': requirements, estimates with the arithmetic, a WebSocket gateway, a message data model on ScyllaDB keyed by channel and time bucket, ordering with Snowflake ids, delivering to a server with a million members, presence, read states, reconnects, and how to present it in 45 minutes."
date: 2026-11-18
area: system-design
level: senior
access: pro_only
kind: practice
series: system-design
tags: [chat-system, websocket, case-study, scylladb, fan-out, presence]
---

My solution to the exercise that follows the [news feed](/en/posts/thiet-ke-news-feed-threads) post: design a Discord-style messaging system. Unlike a feed, chat must deliver within a few hundred ms over always-open connections, keep order per channel and store history forever.

:::summary
```mermaid
flowchart LR
  C["Client"] -->|"POST + nonce"| M["Message service"]
  M --> DB[("ScyllaDB<br/>(channel_id, bucket)")]
  M --> K["Kafka by guild_id"]
  K --> G["Guild service"]
  G -->|"one copy per node"| GW["Gateway nodes"]
  GW -->|"WebSocket"| C
```

- Send over REST (with a `nonce` for **idempotency**), receive over an always-open **WebSocket gateway**.
- Scale: 10M peak connections, 3 billion messages/day ≈ **35K/s**, ~1 PB/year.
- ScyllaDB partitioned by `(channel_id, bucket)`, `message_id` descending: reading history is one contiguous partition read.
- `message_id` is a **Snowflake**: unique, time-ordered, both ordering and cursor.
- **Fan out per gateway node**, not per user: 100K online members become a few hundred internal messages.

**Read on if:** you expect a "design Discord/Slack" interview question.
:::

::::sheet
### Requirements and numbers
Chat must deliver in **< 500 ms**, in order per channel, with unlimited history. The expensive part is **deliveries** and always-open connections, not message writes.

| Quantity | Estimate |
| --- | --- |
| Writes | 35K/s, peak 100K |
| Deliveries | 700K/s |
| Connections | 10M, ~200 gateway nodes |
| Storage | ~1 PB/year incl. replicas |

### Split sending from receiving
Send over **REST** (stateless, easy to scale); receive over an always-open **WebSocket gateway**. In between, the message service writes the DB and publishes to Kafka by `guild_id`.

```mermaid
flowchart TD
  A["Client A"] -->|"POST + nonce"| M["Message service"]
  M --> D[("ScyllaDB")]
  M --> K["Kafka by guild"]
  K --> G["Guild service"]
  G --> N["Gateway node"]
  N -->|WebSocket| B["Client B"]
```

### Message table and ordering
Partition by **`(channel_id, bucket)`**, a bucket being a 10-day window, so partitions stay bounded. `message_id` is a **Snowflake**: time-sorted, so it is both the order and the cursor.

```sql
CREATE TABLE messages (
  channel_id bigint, bucket int,
  message_id bigint, content text,
  PRIMARY KEY ((channel_id, bucket),
               message_id)
) WITH CLUSTERING ORDER BY
  (message_id DESC);
```

### A million-member server
Don't fan out per user over the network. Group by **gateway node**: 100K online users become only ~200 internal messages.

- Fan out per node; each node serves its own connections
- Typing and presence only go to viewers of the channel
- Lazy presence: only members visible in the list
- Coalesce identical reads in front of the database

### Disconnects and retries
Delivery is **at least once**; the client dedupes by `message_id`. A resend with the same `nonce` returns the existing message.

- Heartbeat ~40 s; offline only after a grace period
- Gone seconds: resume with `session_id` + last sequence
- Gone long: backfill with `?after=<last id>`
- Node dies: retry with jitter to avoid a thundering herd

### Remember
- Send over REST, receive over WebSocket: two separate paths.
- Partition by channel + time bucket, cluster by Snowflake.
- Fan out per gateway node, not per user.
- Report success only after a QUORUM write to the DB.
### Interview points
- Why WebSocket over polling? → Pushes instantly, no wasted "anything new?" requests.
- Order within a channel? → Sort by Snowflake `message_id`, not arrival order.
- Channel with 100K online? → Fan out per gateway node, lazy presence.
### Common mistakes
- Partitioning only by `channel_id`: multi-GB partitions after a few years.
- No `nonce`: a flaky network shows the message twice.
- Every client reconnecting at once when a gateway node dies.
::::

## 1. The problem

One @everyone message in a 1-million-member server with 100K members online. Fanning out per user means **100K internal messages** for one message, while the system already delivers 700K times per second.

## 2. Key idea

Split the **send path** (REST, stateless) from the **receive path** (WebSocket, stateful). The expensive part isn't 35K writes per second but **700K deliveries per second** (35K × 20 online readers) and **10M always-open connections** (~200 gateway nodes, ~50K connections each).

| Component | Job |
| --- | --- |
| Gateway | holds WebSockets, heartbeats, pushes events; no business logic |
| Message service | checks permissions, issues `message_id`, writes the DB at `QUORUM`, publishes to Kafka by `guild_id` |
| Guild service | sharded by `guild_id`; knows which node holds each online session of the guild |
| Session registry | Redis `session:{user_id} → gateway_node`, TTL refreshed by heartbeats |

### 2.1 Where do messages live?

| Choice | Use when | Don't use when |
| --- | --- | --- |
| PostgreSQL | guilds, channels, roles, permissions: few writes, relational | 330 TB/year, 100K writes/s: you'd shard by hand |
| ScyllaDB/Cassandra | messages: write-heavy, read by channel and time | you need joins or multi-row transactions |
| Partition by `channel_id` only | | a busy channel becomes a multi-GB partition within years |

Add a `bucket` (a 10-day window derived from `message_id`) to the partition key to keep the busiest channel's partitions under ~100 MB.

### 2.2 Million-member servers, lost connections

- **Fan-out per node**: 100K members across ~200 nodes is 200 messages carrying session lists.
- **Lazy presence**: send presence only for members visible in the member list; typing only to people viewing the channel.
- **Read coalescing**: when many clients load the same channel's history, a data service in front of the DB merges them into one query.
- **Disconnects**: a few minutes away, resume with `session_id` + last sequence number; longer, `GET ?after=<last id>`. A gateway dies: 50K clients reconnect with jitter.

## 3. In Java

```java
// Snowflake: 41 bits of milliseconds | 10 bits machine | 12 bits sequence
synchronized long nextId() {
    long now = clock.millis() - EPOCH;
    if (now == lastMs) {
        seq = (seq + 1) & 0xFFF;
        if (seq == 0) now = waitNextMs(now);          // 4096 ids/ms/machine
    } else seq = 0;
    lastMs = now;
    return (now << 22) | (machineId << 12) | seq;
}
static int bucket(long messageId) {                   // 10-day window
    long ms = (messageId >> 22) + EPOCH;
    return (int) (ms / Duration.ofDays(10).toMillis());
}
// SELECT ... WHERE channel_id = ? AND bucket = ? AND message_id < ? LIMIT 50
// when a bucket runs out, step back one; clients sort by message_id, not arrival order
```

Other languages: gateways are often written in Go, Elixir or Rust to hold many connections per node; the design is the same.

::::deep[The send path in detail]
1. The client sends `POST /channels/{id}/messages` with a `nonce`. The server remembers `(user_id, nonce) → message_id` for a few minutes: a resend returns the original.
2. Return success only after ScyllaDB accepts the write at `QUORUM`. If publishing to Kafka fails after the write, other clients still see the message when loading history; for stronger guarantees use an outbox.
3. The guild service filters out members who can't see the channel and sends one copy to each gateway node with recipients.
4. Delivery is **at least once**: clients deduplicate by `message_id`.
5. Offline users who were @mentioned or DMed get a push via APNs/FCM.
::::

## 4. Working with AI

**Give the AI:** the estimation table, the CQL schema, a sequence diagram of the send path, a failure-mode table.

**Check in the AI's design:**

- [ ] The partition key includes a time window, not just `channel_id`.
- [ ] Ordering relies on `message_id` (Snowflake), not client clocks.
- [ ] Fan-out is grouped per gateway node.
- [ ] Sends carry a `nonce`; clients deduplicate by `message_id`.
- [ ] There's a cursor-based catch-up path after long disconnects.

## 5. Exercises

### Exercise 1: An AI-proposed design

The AI proposes a PostgreSQL table `messages(id serial, channel_id, created_at, body)` with an index on `(channel_id, created_at)`; on each message the service publishes individually to every online member through Redis pub/sub channel `user:{id}`. Name three problems at 35K messages/s and 1M members.

::::deep[Solution to Exercise 1]
- **`serial` + `created_at`**: a single id issuer bottlenecks sharding; two messages in the same millisecond have no stable order. Use Snowflake.
- **PostgreSQL for 330 TB/year**: manual sharding, and a huge append-only table is hard to VACUUM. Use ScyllaDB partitioned by `(channel_id, bucket)`.
- **Per-user fan-out**: an @everyone becomes 100K publishes. Group by gateway node, only online members with permission.
::::

### Exercise 2: Offline for 3 hours

A phone loses network for 3 hours, then reconnects; the user is in 40 channels. What does the client do to miss nothing, duplicate nothing, and not flood the server?

::::deep[Solution to Exercise 2]
It's past the resume window, so open a new session. Catch up only the open channel with `GET /channels/{id}/messages?after=<last_message_id>`; other channels need only unread counts (compare `read_states` with each channel's `last_message_id`) and load when opened. Snowflake as cursor means nothing is missed; deduplicating by `message_id` means no duplicates. Reconnect with jittered backoff.
::::

## Summary

- Send over REST with a `nonce`, receive over the WebSocket gateway.
- Messages in ScyllaDB, partitioned by `(channel_id, bucket)`.
- Snowflake is both order and cursor.
- Fan out per gateway node; lazy presence; coalesced reads.
- Report success after a `QUORUM` write; clients deduplicate by `message_id`.

Read more: [Designing a URL shortener](/en/posts/thiet-ke-url-shortener).

## Useful phrases for interviews

- "I'd split the send path from the receive path: REST in, WebSocket out."
- "The expensive part isn't writes, it's deliveries and open connections."
- "Messages are partitioned by channel and a ten-day bucket to keep partitions bounded."
- "Snowflake ids give us ordering and a pagination cursor for free."
- "Delivery is at-least-once, so the client dedupes by message id."
- "We fan out per gateway node, not per user."
- "Presence is lazy in large guilds: you only get updates for members you can see."
- "On reconnect, the client resumes the session or backfills with an after-cursor."
- "Jittered backoff keeps fifty thousand reconnects from arriving at the same instant."
- "End-to-end encryption would rule out server-side search, so it's a product decision."
