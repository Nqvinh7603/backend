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

Each client holds a WebSocket to a gateway node. The message service assigns a Snowflake id (server-issued, increasing over time), writes the message to Cassandra/ScyllaDB by channel, then sends one copy to each gateway node with members of that channel.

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

## 1. Partition messages by channel and time range

When someone opens a channel, the client needs the newest messages, then older ones as they scroll up. The table is laid out for exactly that read:

```sql
CREATE TABLE messages (
  channel_id bigint, bucket int, message_id bigint, content text,
  PRIMARY KEY ((channel_id, bucket), message_id)
) WITH CLUSTERING ORDER BY (message_id DESC);
```

Within a partition, messages sit next to each other, newest first, so a page of history is one contiguous read with the cursor `?before=<message_id>`. `bucket` is a time range, for example 10 days. Without it, a busy channel's partition would keep growing forever.

## 2. 200 copies reach a channel with 100K users online

The 100K users are spread over about 200 gateway nodes, 500 per node on average. The guild service sends only 200 copies, and each node pushes the message over the WebSockets it already holds. Sending to each user separately would turn one message into 100K copies through the broker.

The online status of 100K people changes constantly, so it only goes to those who have the member list open.

## 3. A dead gateway node makes 50K clients reconnect

If all 50K clients came back at once, the surviving nodes could overload too. Clients therefore wait with jittered backoff: delays that grow and are randomized.

Once reconnected, the client sends its session id and the last sequence it received to pick up what it missed. If the session is gone, it calls the API with `?after=<message_id>` to catch up.

## Follow-up questions

- **Do you need global ordering?** No, only the order within a channel matters.
- **How does message search work?** Index asynchronously into Elasticsearch via Kafka.
- **Trap:** Sort by client timestamp and a device with a wrong clock can put a reply above its question. Sort by the id the server issued.
