---
title: "Design a Discord-like chat: storing messages, keeping order, and fan-out to a channel with 100K online users?"
level: senior
access: max
order: 550
subtopic: classic-designs
tier: extended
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
  wrong:
    - "100K copies per message swamp the broker. Grouping by node needs only about 200."
    - "100K clients polling every second means 100K queries a second on the DB, mostly empty, and up to a second of delay."
    - "Clients already hold a WebSocket to a gateway node. Holding 100K connections is the gateway's job, not the guild service's."
---

## Short answer

Clients hold a **WebSocket to a gateway node**; the message service assigns a **Snowflake id** (server-issued, time-ordered), writes to **Cassandra/ScyllaDB** by channel, then sends **one copy per gateway node**.

```mermaid
flowchart TD
  C["Client sends via API"] --> M["Message service<br/>assigns Snowflake id"]
  M --> DB["ScyllaDB<br/>channel_id, bucket"]
  M -->|"publish event"| G["Guild service"]
  G -->|"one copy per node"| GW["Gateway node"]
  GW -->|"WebSocket"| U["Channel members"]
```


**3 points to say:**

1. Snowflake ids decide order.
2. Fan out per gateway node, not per user.
3. Node down: jittered reconnect, catch up.

## 1. How are messages stored?

Like a post office: it doesn't deliver each letter to each house from the centre, it sends one bag to each local branch.

```sql
CREATE TABLE messages (
  channel_id bigint, bucket int, message_id bigint, content text,
  PRIMARY KEY ((channel_id, bucket), message_id)
) WITH CLUSTERING ORDER BY (message_id DESC);
```

- **`bucket`** (e.g. 10 days) stops partitions growing forever.
- Scrolling history reads one contiguous range, cursor `?before=`.

## 2. Fan-out for a channel with 100K online?

- 100K users across ~200 gateway nodes: send **~200 copies**, each node pushes to its own connections.
- **Lazy presence**: online status only goes to people viewing the member list.

## 3. A gateway node dies (50K connections)?

- Clients reconnect with **jittered backoff** (growing, randomized waits) so they don't stampede.
- Resume with session id + last sequence; otherwise catch up with `?after=`.

## Follow-up questions

- **Need global ordering?** No, only within a channel.
- **Message search?** Index asynchronously into Elasticsearch via Kafka.
- **Trap:** "Sort by client timestamp." Client clocks drift; use server ids.
