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
### Load estimates for a chat system
Messages must arrive in under 500 ms and in order within each channel. Deliveries and always-open connections use the most resources.

| Quantity | Estimate |
| --- | --- |
| Writes | 35K/s, peak 100K |
| Deliveries | 700K/s |
| Connections | 10M, ~200 gateway nodes |
| Storage | ~1 PB/year incl. replicas |

### Send over REST, receive over WebSocket
Clients send over REST and receive over a **WebSocket gateway**. In between, the message service writes to the database and publishes to Kafka by `guild_id`.

```mermaid
flowchart TD
  A["Client A"] -->|"POST + nonce"| M["Message service"]
  M --> D[("ScyllaDB")]
  M --> K["Kafka by guild"]
  K --> G["Guild service"]
  G --> N["Gateway node"]
  N -->|WebSocket| B["Client B"]
```

### Partition messages by channel and time
The partition key is `(channel_id, bucket)`, with 10-day buckets to keep partitions small. `message_id` is a **Snowflake ID** that grows with time, so it gives order and a cursor.

```sql
CREATE TABLE messages (
  channel_id bigint, bucket int,
  message_id bigint, content text,
  PRIMARY KEY ((channel_id, bucket),
               message_id)
) WITH CLUSTERING ORDER BY
  (message_id DESC);
```

### Fan-out per gateway node for large servers
During **fan-out**, each gateway node receives one copy. 100,000 online users need only about 200 internal messages.

- Each node delivers to its own connections
- Send typing events only to that channel's viewers
- Send presence only for members visible in the list
- Merge identical reads before the database

### WebSocket reconnects and duplicate messages
Messages are delivered **at least once**, so the client drops duplicates by `message_id`. A resend with the same `nonce` returns the existing message.

- Clients send a heartbeat about every 40 s
- Offline for minutes: resume with `session_id`
- Offline for longer: backfill with `?after=<last id>`
- Gateway dies: wait a random time, then reconnect

### Remember
- Send over REST, receive over WebSocket.
- Partition by channel and bucket, cluster by Snowflake ID.
- Fan out per gateway node to reduce internal calls.
- Report success only after a QUORUM write.
### Interview points
- Why WebSocket instead of polling? → The server pushes at once, so clients don't keep asking.
- How do you keep messages in order? → Clients sort by `message_id`, not arrival order.
- A channel with 100,000 online? → Fan out per gateway node and send only visible presence.
### Common mistakes
- Partitioning only by `channel_id`, which grows to many GB.
- Having no `nonce`, so a retry shows the message twice.
- Every client reconnecting at once when a gateway dies.
::::

A Discord server has a million members, 100,000 of them have the app open, and an admin types `@everyone maintenance tonight`. If the chat service sends to each online person separately, one line of text becomes 100,000 internal calls.

And the system was already busy. 3 billion messages a day is 35,000 per second, each seen by about 20 people who are online, so that makes 700,000 deliveries per second. On top of that, 10 million connections have to stay open. Writing a message to the database is the light part. The heavy part is getting it in front of readers within half a second.

## Send messages with REST and receive them through a WebSocket gateway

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

## Fan out @everyone per gateway to cut internal calls

For the `@everyone` message above, the 100,000 people online are spread over about 200 gateways. The guild service knows who is on which machine, so it sends each machine one copy with a list of recipients, and that machine pushes it down its own connections. 100,000 calls become 200.

Online status (presence) and the "typing" line also need fewer sends. In a big server, send the status only of people currently visible in the member list, and send "typing" only to people who have that channel open. Skip this, and one big server can choke the gateways just because everyone logs in after dinner.

## Store messages in ScyllaDB with buckets and Snowflake IDs

Servers, channels, roles and permissions change rarely and refer to each other a lot, so leave them in PostgreSQL. Messages are different: about 330 TB a year before copies, written all the time, and read in almost exactly one way, "50 messages before this point in this channel". That suits ScyllaDB or Cassandra.

Partitioning by `channel_id` alone isn't enough. After a few years a busy channel becomes a partition of many GB, and reading it is slow. Add a 10-day window to the key and even the busiest channel stays under about 100 MB.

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

A Snowflake id has the time in its first bits, so one number does three jobs: it identifies the message, puts it in order, and marks where to load from next. Clients must sort by this id. If they sort by arrival, two people can see the same conversation differently. Don't sort by the time on the user's phone either, because its clock may be wrong.

## Reconnect the WebSocket and load missed messages

The client sends a heartbeat about every 40 seconds so the gateway knows it's alive. After losing the network for a few minutes, it comes back with its `session_id` and the number of the last event it saw, and the gateway replays the rest. If it was away longer, it opens a new session and loads with `?after=<last message id>`. A message may arrive twice, and the client ignores ids it already has.

The dangerous moment is when a gateway dies and 50,000 clients reconnect in the same second, all loading the history of the same channel. Two things help: clients wait a random moment before reconnecting, and a service in front of the database merges identical reads into one query.

## Exercises

### Exercise 1: Find the flaws in a PostgreSQL and Redis chat design

A PostgreSQL table `messages(id serial, channel_id, created_at, body)` with an index on `(channel_id, created_at)`. Each new message is published separately to every online person through the Redis channel `user:{id}`. With 35,000 messages per second and a server of one million members, which three problems do you see?

::::deep[Solution to Exercise 1]
`serial` comes from one place and becomes a bottleneck the day you shard, and two messages with the same `created_at` have no order. Use Snowflake.

330 TB a year in PostgreSQL means sharding by hand and looking after VACUUM on enormous tables. Move messages to ScyllaDB with the partition `(channel_id, bucket)`.

Publishing per person turns one `@everyone` into 100,000 publishes. Group by gateway, and send only to online people who may see the channel.
::::

### Exercise 2: Sync messages after 3 hours offline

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
