---
title: "Design a Discord-like chat: storing messages, keeping order, and fan-out to a channel with 100K online users?"
level: senior
access: pro
order: 200
tags: [classic-design, chat, cassandra, fan-out]
posts: [thiet-ke-he-thong-chat-discord, pet-project-thuc-hanh]
related: [chat-websocket-vs-polling, news-feed-fan-out-on-write-vs-read]
---

## Short answer

Clients hold a WebSocket to a gateway node; messages are sent via the API, the message service assigns a Snowflake id, writes to ScyllaDB/Cassandra partitioned by `(channel_id, time bucket)` and clustered by `message_id` descending, then publishes an event. The guild service knows which gateway each session lives on, so it sends one copy per node with the session list. Ordering within a channel comes from time-ordered ids assigned at a single writer for that channel; clients load history with `?before=` (cursor).

## Deep dive

**Estimates:** 10 million online, 1 billion messages/day ≈ 12K writes/s, peak ~50K; ~200 B per message → 200 GB/day, write-heavy and append-only.

**Data model:**

```sql
CREATE TABLE messages (
  channel_id bigint, bucket int, message_id bigint,
  author_id bigint, content text,
  PRIMARY KEY ((channel_id, bucket), message_id)
) WITH CLUSTERING ORDER BY (message_id DESC);
```

`bucket` (e.g. 10 days) stops partitions growing forever for channels active for years. Scrolling history is a range scan on one partition. A 1–1 chat is a conversation with two members; read state is `last_read_message_id` on the membership table.

**Why Cassandra/ScyllaDB:** sequential (LSM) writes are very fast, it scales horizontally, and queries are always by key. The cost: no joins, no transactions, deletes create tombstones that slow reads, tables must be designed per query, consistency is tuned via quorum.

**Fan-out to 100K online:** don't make 100K individual calls. The guild service groups by gateway node (~200 nodes); each node gets one copy and pushes to its own connections. Lazy presence (only to users viewing the member list), typing events only to users with the channel open, and request coalescing when many users load the same history page.

**A gateway node dies (50K connections):** clients reconnect with jittered backoff and resume with session id + last sequence; if resume fails, they backfill with `?after=`. Presence has a grace period so friends don't see a flicker of offline/online.

## Tips & follow-ups

- Global ordering isn't needed; only per-channel ordering, so each channel is routed to one shard/partition.
- Follow-up: "Message search?" Index asynchronously into Elasticsearch via Kafka.
- Senior signal: hot partitions for huge channels; smaller buckets and caching the latest messages.
- **Common misconception:** sort by the client's timestamp. Client clocks drift; use server-assigned ids.
