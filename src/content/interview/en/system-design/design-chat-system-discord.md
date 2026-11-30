---
title: "Design a Discord-like chat: storing messages, keeping order, and fan-out to a channel with 100K online users?"
level: senior
access: pro
order: 550
subtopic: classic-designs
tags: [classic-design, chat, cassandra, fan-out]
posts: [thiet-ke-he-thong-chat-discord, pet-project-thuc-hanh]
related: [chat-websocket-vs-polling, news-feed-fan-out-on-write-vs-read]
---

## Short answer

Clients hold a **WebSocket to a gateway node**; messages are sent through an API, the message service assigns a **Snowflake id**, writes to **ScyllaDB/Cassandra** partitioned by `(channel_id, time bucket)`, then publishes an event. The **guild service** knows which gateway each session is on, so it sends **one copy per node**. Channel order follows server-assigned ids; history loads with a `?before=` cursor.

## 1. Estimates

| Quantity | Number |
|---|---|
| Online users | 10 million |
| Messages | 1 billion/day ≈ 12K writes/s, peak ~50K |
| Storage | ~200 B/message → 200 GB/day, append-only |

## 2. Data model

```sql
CREATE TABLE messages (
  channel_id bigint, bucket int, message_id bigint,
  author_id bigint, content text,
  PRIMARY KEY ((channel_id, bucket), message_id)
) WITH CLUSTERING ORDER BY (message_id DESC);
```

- **`bucket`** (e.g. 10 days) stops partitions growing forever for channels active for years.
- Scrolling history = one **range scan** on one partition.
- A 1–1 chat is a two-member conversation; read state = `last_read_message_id` on the members table.

## 3. Why Cassandra/ScyllaDB?

| Pros | Cons |
|---|---|
| Very fast sequential writes (LSM) | No joins, no transactions |
| Scales horizontally | Deletes create tombstones that slow reads |
| Queries always by key | Tables designed per query; consistency tuned via quorum |

## 4. Fan-out for a channel with 100K online?

- **Don't** make 100K separate calls: the guild service groups by gateway node (~200 nodes); each node gets one copy and pushes to its own connections.
- **Lazy presence**: sent only to people viewing the member list; typing only to people with the channel open.
- **Request coalescing** when many people load the same chunk of history.

## 5. A gateway node dies (50K connections)?

- Clients reconnect with **backoff and jitter**, resuming with session id + last sequence.
- If resume fails, catch up with `?after=`.
- Presence has **a grace period** so users don't flicker offline/online.

## Summary

- WebSocket to gateways; send via API; server-assigned Snowflake ids.
- Cassandra/ScyllaDB, partition `(channel_id, bucket)`, sorted by id descending.
- One copy per gateway node for fan-out, lazy presence.
- Jittered reconnect, resume or catch up by cursor.

## Follow-up questions

- **Do you need global ordering?** No, only within a channel; route each channel to one shard/partition.
- **Message search?** Index asynchronously into Elasticsearch via Kafka.
- **Trap:** "Sort by client timestamp." Client clocks drift; use server-assigned ids.

::::deep[Hot partitions for huge channels]
A channel with hundreds of thousands of constantly active members sends most reads and writes to one partition. To relieve it: **smaller buckets** (per day instead of 10 days) to spread load over time, **cache the latest messages** of the channel (most people read only the last few dozen), and coalesce duplicate read requests before they reach the DB.
::::
