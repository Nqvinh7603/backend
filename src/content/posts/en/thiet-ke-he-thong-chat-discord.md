---
title: "Designing a Discord-style chat system: WebSocket gateways, message storage and fan-out for huge servers"
description: "An admin types @everyone in a server with 100,000 people online. We follow that message through the sending path, the receiving path, a table split by channel and time, and down to a phone that just got its signal back."
date: 2026-11-18
area: system-design
level: senior
access: pro_only
kind: practice
series: system-design
tags: [chat-system, websocket, case-study, scylladb, fan-out, presence]
---

:::summary
Messages go up through an ordinary REST request and come down over a WebSocket that stays open. Delivery is the expensive part, so each machine holding connections receives one copy and shares it out among its own users. Messages live in ScyllaDB, split by channel and a 10-day window, ordered by Snowflake id.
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

A Discord server has a million members, 100,000 of them have the app open, and an admin types `@everyone maintenance tonight`. If the chat service sends to each online person separately, one line of text becomes 100,000 internal calls.

And the system was already busy. 3 billion messages a day is 35,000 per second, each seen by about 20 people who are online, so that makes 700,000 deliveries per second. On top of that, 10 million connections have to stay open. Writing a message to the database is the light part. The heavy part is getting it in front of readers within half a second.

## One way up, another way down

Sending a message is a REST request like in any other API: if it fails, send it again, and if you need more capacity, add machines. Receiving is what needs WebSocket, because the server has to push. The machines holding WebSockets are called gateways. Each carries about 50,000 connections, so 10 million need around 200 machines. Keep business logic out of them, because every gateway deploy disconnects tens of thousands of people.

```mermaid
flowchart LR
  C["Client"] -->|"POST + nonce"| M["Message service"]
  M --> DB[("ScyllaDB<br/>(channel_id, bucket)")]
  M --> K["Kafka by guild_id"]
  K --> G["Guild service"]
  G -->|"one copy per node"| GW["Gateway nodes"]
  GW -->|"WebSocket"| C
```

A message travels like this. The client attaches a `nonce`, a random string it made for that message. If the network flickers and the client sends again, the server recognises the `nonce` and returns the earlier message, so nobody sees it twice. The message service checks permissions, assigns an id, writes to the database at `QUORUM`, and only then reports success. After that the message goes to Kafka. If the Kafka step fails, the message is still in the history and anyone reopening the channel will see it. For a stronger guarantee, use an outbox.

## One copy per machine is enough

Back to `@everyone`. The 100,000 people online are spread over about 200 gateways. The guild service knows who is on which machine, so it sends each machine one copy with a list of recipients, and that machine pushes it down its own connections. 100,000 calls become 200.

The green online dots and the "typing" line need the same thrift. In a big server, send the status only of people currently visible in the member list, and send "typing" only to people who have that channel open. Skip this, and one big server can choke the gateways just because everyone logs in after dinner.

## Storing messages so scrolling up stays fast

Servers, channels, roles and permissions change rarely and refer to each other a lot, so leave them in PostgreSQL. Messages are different: about 330 TB a year before copies, written all the time, and read in almost exactly one way, "50 messages before this point in this channel". That suits ScyllaDB or Cassandra.

Partitioning by `channel_id` alone isn't enough. After a few years a busy channel becomes a partition of many GB, and reading it is sluggish. Add a 10-day window to the key and even the busiest channel stays under about 100 MB.

```java
// Snowflake: 41 bits of milliseconds | 10 bits machine | 12 bits sequence
synchronized long nextId() {
    long now = clock.millis() - EPOCH;
    if (now < lastMs) throw new IllegalStateException("clock moved backwards");
    if (now == lastMs) {
        seq = (seq + 1) & 0xFFF;
        if (seq == 0) now = waitNextMs(now);          // 4096 ids used up in this millisecond
    } else seq = 0;
    lastMs = now;
    return (now << 22) | (machineId << 12) | seq;
}
static int bucket(long messageId) {                   // 10-day window
    long ms = (messageId >> 22) + EPOCH;
    return (int) (ms / Duration.ofDays(10).toMillis());
}
// SELECT ... WHERE channel_id = ? AND bucket = ? AND message_id < ? LIMIT 50
// fewer than 50 messages? step back to the previous bucket
```

A Snowflake id has the time in its first bits, so one number does three jobs: it identifies the message, puts it in order, and marks where to load from next. Clients must sort by this id. If they sort by arrival, two people can see the same conversation differently. Don't trust the clock on the user's phone either.

## A phone coming out of the lift

The client sends a heartbeat about every 40 seconds so the gateway knows it's alive. After losing the network for a few minutes, it comes back with its `session_id` and the number of the last event it saw, and the gateway replays the rest. If it was away longer, it opens a new session and loads with `?after=<last message id>`. A message may arrive twice, and the client ignores ids it already has.

The dangerous moment is when a gateway dies and 50,000 clients reconnect in the same second, all loading the history of the same channel. Two things help: clients wait a random moment before reconnecting, and a service in front of the database merges identical reads into one query.

## Exercises

### Exercise 1: The AI's design

A PostgreSQL table `messages(id serial, channel_id, created_at, body)` with an index on `(channel_id, created_at)`. Each new message is published separately to every online person through the Redis channel `user:{id}`. With 35,000 messages per second and a server of one million members, which three problems do you see?

::::deep[Solution to Exercise 1]
`serial` comes from one place and becomes a bottleneck the day you shard, and two messages with the same `created_at` have no order. Use Snowflake.

330 TB a year in PostgreSQL means sharding by hand and looking after VACUUM on enormous tables. Move messages to ScyllaDB with the partition `(channel_id, bucket)`.

Publishing per person turns one `@everyone` into 100,000 publishes. Group by gateway, and send only to online people who may see the channel.
::::

### Exercise 2: Offline for 3 hours

A phone loses the network for 3 hours and gets it back. The user is in 40 channels. What does the client do so that it misses nothing, shows nothing twice, and doesn't flood the server?

::::deep[Solution to Exercise 2]
It's too late to resume the old session, so open a new one, after a random wait. Catch up only the channel that is open, with `GET /channels/{id}/messages?after=<last_message_id>`.

The other 39 channels only need to know whether something is unread: compare the last message read with the channel's `last_message_id`. Load a channel when the user opens it. Loading from a Snowflake marker means nothing is missed, and skipping known ids means nothing shows twice.
::::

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
