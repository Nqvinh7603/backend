---
title: "Design a Discord-like chat: storing messages, keeping order, and fan-out to a channel with 100K online users?"
level: senior
access: pro
order: 550
subtopic: classic-designs
tags: [classic-design, chat, cassandra, fan-out]
posts: [thiet-ke-he-thong-chat-discord, pet-project-thuc-hanh]
related: [chat-websocket-vs-polling, news-feed-fan-out-on-write-vs-read]
quiz:
  question: "A channel has 100K users online, spread over ~200 gateway nodes. How does the guild service fan out one message?"
  options:
    - "Send 100K copies through a broker, one per user"
    - "Write it to the DB and have clients poll the DB every second"
    - "Have each client open its own connection to the guild service"
    - "Send one copy per gateway node, and each node pushes to its users"
  answer: 3
  why: "Group by gateway node: about 200 copies instead of 100K, and each node pushes over the WebSockets it already holds. Polling the DB with 100K users means hundreds of thousands of mostly empty queries per second."
---

## Short answer

Clients hold a **WebSocket to a gateway node** and send messages through an API; the message service assigns a **Snowflake id**, writes to **ScyllaDB/Cassandra** partitioned by `(channel_id, time bucket)`, and the **guild service** sends **one copy per gateway node**.

```mermaid
flowchart TD
  C["Client sends via API"] --> M["Message service<br/>assigns Snowflake id"]
  M --> DB["ScyllaDB<br/>channel_id, bucket"]
  M -->|"publish event"| G["Guild service"]
  G -->|"one copy per node"| GW["Gateway node"]
  GW -->|"WebSocket"| U["Channel members"]
```

**3 points to say:**

1. **Server-assigned Snowflake ids** define order within a channel; rows sorted by id descending, history loaded with a `?before=` cursor.
2. A channel with 100K online: **group by gateway node** (~200 nodes, one copy each); **lazy presence**, sent only to people watching.
3. A gateway node dies: reconnect with **jittered backoff**, **resume** with session id + last sequence, otherwise backfill with `?after=`.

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

## Follow-up questions

- **Do you need global ordering?** No, only within a channel; route each channel to one shard/partition.
- **Message search?** Index asynchronously into Elasticsearch via Kafka.
- **Trap:** "Sort by client timestamp." Client clocks drift; use server-assigned ids.

::::deep[Hot partitions for huge channels]
A channel with hundreds of thousands of constantly active members sends most reads and writes to one partition. To relieve it: **smaller buckets** (per day instead of 10 days) to spread load over time, **cache the latest messages** of the channel (most people read only the last few dozen), and coalesce duplicate read requests before they reach the DB.
::::
