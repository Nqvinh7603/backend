---
title: "Designing a Discord-style chat system: WebSocket gateways, message storage and fan-out for huge servers"
description: "A worked solution to the exercise 'design a messaging system like Discord': requirements, estimates with the arithmetic, a WebSocket gateway, a message data model on ScyllaDB keyed by channel and time bucket, ordering with Snowflake ids, delivering to a server with a million members, presence, read states, reconnects, and how to present it in 45 minutes."
date: 2026-11-18
area: system-design
level: senior
kind: practice
series: system-design
tags: [chat-system, websocket, case-study, scylladb, fan-out, presence]
---

My solution to the exercise that follows the [news feed](/en/posts/thiet-ke-news-feed-threads) post: design a Discord-style messaging system. Unlike a feed, chat must deliver within a few hundred ms over always-open connections, keep order per channel and store history forever.

:::summary
- Send over REST (with a `nonce` for idempotency), receive over an always-open **WebSocket gateway**.
- Scale: 10M peak connections, 3 billion messages/day ≈ 35K/s (peak ~100K), ~1 PB/year.
- ScyllaDB, partitioned by `(channel_id, bucket)`, clustered by `message_id` descending: history is one contiguous partition read.
- `message_id` is a **Snowflake** id: unique, time-sortable, both the order and the cursor.
- Fan out per **gateway node**, not per user: 100K online people become a few hundred internal messages.
- Delivery is **at-least-once**, clients dedupe by `message_id`; after a drop, resume or fetch `?after=<last id>`.
- #1 trap: partitioning by `channel_id` alone; a busy channel becomes a multi-GB partition within a few years.

**Picture it:** the gateway is a switchboard holding millions of open lines; the message service is a post office that stamps a sequence number, files the letter, then sends one copy to each switchboard with someone waiting.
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

## 1. Clarify the requirements

**Key idea:** guilds with many channels, DMs, real-time delivery, history, presence, unread counts; voice, video and large files are out of scope.

Non-functional: delivery p99 < 500 ms, correct order within a channel, never lose a message once "sent" is confirmed, guilds up to 1 million members.

::::deep[Feature list]
- Guilds with many text channels; one-to-one and small group DMs; edit and delete; scroll back through unlimited history.
- Send a message and every online member of the channel sees it in < 500 ms.
- Presence online/offline/idle (typing indicators are a bonus); unread counts per channel; @mentions trigger a push when offline. Highly available.
::::

## 2. Estimate

**Key idea:** the expensive part is deliveries and 10M always-open connections, not 35K message writes per second.

| Quantity | Math | Result |
| --- | --- | --- |
| Message writes | 30M DAU × 100 = 3 × 10⁹/day ÷ 10⁵ | **30–35K/s**, peak ×3 ≈ **100K/s** |
| Deliveries | 35K × 20 online people | **700K/s**, ~2M/s at peak |
| Storage | 3 × 10⁹ × 300 B ≈ **900 GB/day** ≈ 330 TB/year, ×3 replicas | **1 PB/year** |
| Connections | 10M ÷ ~50K per node | **~200 nodes**; heartbeats 10M / 40 ≈ 250K/s |

::::deep[Estimation assumptions]
- 150M MAU, 30M DAU, 10M concurrent connections at peak; 100 messages per DAU per day; 300 bytes per message including metadata; each message reaches 20 online people on average.
- Nothing is deleted, so storage must grow by adding nodes online.
- Each WebSocket connection costs a few tens of KB of memory; heartbeats every 40 seconds.
::::

## 3. High-level architecture

**Key idea:** split the send path (REST, stateless) from the receive path (WebSocket, stateful); in between sit the message service and a fan-out layer that knows who's online where.

```mermaid
flowchart LR
  C[Client] -->|POST message| API[API / Message service]
  API --> DB[(ScyllaDB: messages)]
  API --> K[Kafka: keyed by guild_id]
  K --> GS[Guild service: who is online, on which node]
  GS --> G1[Gateway node 1]
  GS --> G2[Gateway node N]
  G1 -->|WebSocket| C
  GS -.->|offline + mention| PN[Push notification]
  C -->|WebSocket: heartbeat, presence| G1
```

| Component | Job |
| --- | --- |
| Gateway | Holds WebSockets, heartbeats, pushes events; no business logic |
| Message service | Checks permissions, assigns `message_id`, writes the DB, publishes to Kafka by `guild_id` |
| Guild service | Sharded by `guild_id` (consistent hashing); knows which node each online session is on |
| Session registry | Redis `session:{user_id} → {gateway_node, session_id}` |

::::deep[Component details]
- The gateway authenticates on connect; one node holds tens of thousands of connections thanks to epoll-style I/O ([I/O models and epoll](/en/posts/io-model-epoll-va-file-descriptor)).
- The message service checks permissions from a cache. Kafka partitions keyed by `guild_id` keep order within a guild.
- Each guild service instance keeps in memory the online sessions of the guilds it owns.
- The session registry's TTL is refreshed by heartbeats.
::::

## 4. Data model and message order

**Key idea:** reading history is always "the 50 messages before X in channel Y", so partition by channel + time window; Snowflake gives order and a cursor for free.

```sql
-- ScyllaDB (CQL)
CREATE TABLE messages (
  channel_id  bigint,
  bucket      int,          -- 10-day window number, derived from the timestamp in message_id
  message_id  bigint,       -- Snowflake
  author_id   bigint,
  content     text,
  edited_at   timestamp,
  deleted     boolean,
  PRIMARY KEY ((channel_id, bucket), message_id)
) WITH CLUSTERING ORDER BY (message_id DESC);

CREATE TABLE read_states (  -- what each user has read
  user_id bigint, channel_id bigint, last_read_id bigint, mention_count int,
  PRIMARY KEY (user_id, channel_id)
);
```

Reading history: `SELECT ... WHERE channel_id = ? AND bucket = ? AND message_id < ? LIMIT 50`, stepping back a bucket when the current one runs out. Clients render by `message_id`, never by arrival order.

:::pitfall[Partitioning messages by channel_id alone]{level=senior}
After a few years a busy channel's partition holds millions of rows, GBs of data: compaction, repair and tombstones slow the whole node. Add a time `bucket` to the partition key and keep the busiest channel's partition under ~100 MB.
:::

:::tradeoff[ScyllaDB/Cassandra or PostgreSQL for messages]{level=senior}
| | PostgreSQL | ScyllaDB/Cassandra |
| --- | --- | --- |
| Strengths | Transactions, flexible indexes, familiar | Very cheap LSM writes, built-in partitioning and replication, nodes added online |
| Weaknesses | 330 TB/year and 100K writes/s force you to shard it yourself; a giant append-only table is hard to run (VACUUM, index bloat) | Queries only by partition key, no joins, edits and deletes create tombstones, consistency chosen per query (`QUORUM` for message writes) |

For "write-heavy, read by channel and time", wide-column wins.
:::

::::deep[Data model and Snowflake details]
- Guilds, channels, roles and permissions live in PostgreSQL with heavy caching.
- The member list of a large guild (1M rows) lives in ScyllaDB, partitioned by `(guild_id, bucket)`. Guilds, channels and roles are relational and rarely written.
- Quiet channels have many empty buckets: store the channel's `last_message_id` to jump straight there.
- A Snowflake id is time + machine + sequence. Two messages in the same millisecond from two machines get an arbitrary but **consistent** order for everyone, which is enough for chat.
- The general channel of a big server gets hundreds of messages a minute; the first page of a giant partition still reads fast, the maintenance is what hurts. Tombstones are delete markers.
- Discord has said publicly that they bucket with 10-day windows.
::::

## 5. Sending and delivering a message

**Key idea:** send with a `nonce`, write the DB before confirming, fan out to each gateway node, clients dedupe by `message_id`.

```mermaid
sequenceDiagram
  participant A as Client A
  participant M as Message service
  participant D as ScyllaDB
  participant K as Kafka
  participant G as Guild service
  participant N as Gateway node
  participant B as Client B
  A->>M: POST /channels/42/messages (nonce)
  M->>D: INSERT (QUORUM)
  M-->>A: 200 message_id
  M->>K: MESSAGE_CREATE
  K->>G: event by guild
  G->>N: one copy per node with recipients
  N->>B: WebSocket dispatch
```

| Point | How |
| --- | --- |
| Idempotent sends | The server remembers `(user_id, nonce) → message_id` for a few minutes; a resend returns the existing message ([idempotency](/en/posts/idempotency-trong-he-thong-phan-tan)) |
| Write first, publish second | Confirm only once the DB has it at `QUORUM`; for stronger guarantees, the outbox pattern |
| Offline | @mentions or DMs go through push (APNs/FCM) |

::::deep[Send path details]
- The client generates the `nonce`, because flaky networks make clients resend.
- If publishing to Kafka fails after the write, other clients still see the message when they load history.
- The guild service checks permissions before delivery, filtering out members who can't see the channel; role-based permissions, cached per guild.
- Unread counts are computed on app open: `read_states` compared with each channel's `last_message_id`.
::::

## 6. A server with a million members

**Key idea:** group fan-out by gateway node, deliver only to people online and viewing, and send only the presence users can actually see.

| Technique | How |
| --- | --- |
| Fan-out per node | 100K members on ~200 nodes: 200 messages carrying session lists; internal network cost drops ~500× |
| Only active viewers | Typing and presence go only to people with the channel open |
| Lazy presence | Only presence for members shown in the (paginated) member list |

:::til[Coalesce identical reads in front of the database]{level=senior}
An @everyone message to 100K people makes a flood of clients reload one channel's history. A "data service" in front of the DB merges identical in-flight reads into one query (request coalescing, like singleflight): an effective shield for hot partitions.
:::

::::deep[More on huge servers]
- Each node loops over its own connections to deliver.
- New messages still go to everyone who can see the channel so unread markers update, but can be collapsed into a lighter event.
- A 1M-member server doesn't broadcast every online/offline change to everyone.
- Slowmode and rate limits: cap messages per user per channel so one channel can't become a storm.
- A hot guild: if one guild service instance can't keep up, split that guild into shards by channel.
- Discord described doing coalescing (in Rust) when they moved to ScyllaDB.
::::

## 7. Connections, presence and reconnects

**Key idea:** missed heartbeats close the session and mark the user offline; short drops resume, long ones backfill with a cursor.

| Situation | Handling |
| --- | --- |
| Heartbeat ~40 s | Missing ones mean a lost connection; presence changes after a grace period so it doesn't flicker |
| Gone a few minutes | Resume with `session_id` + last sequence number; the gateway replays what's missing |
| Can't resume | `GET /channels/{id}/messages?after=<last id>` for open channels |
| Gateway node dies | 50K clients reconnect elsewhere, retrying with jitter ([timeouts, retries and circuit breakers](/en/posts/timeout-retry-va-circuit-breaker)) |

::::deep[Heartbeats, resume and supporting pieces]
- The gateway sets the heartbeat interval; the grace period keeps mobile users on flaky networks from flickering online/offline.
- This is exactly the liveness and timing wheel problem: 10M sessions, one timing wheel per gateway node for its own sessions.
- Every event sent down has a sequence number within the session; the missing part comes from the gateway or a few-minute event buffer in Redis.
- Longer drops reload from `last_read_id`. With Snowflake ids as the cursor, nothing is missed or duplicated.
- Random jitter keeps clients from all hitting at once (a thundering herd).
- **Search**: the message service emits events and a consumer indexes them into Elasticsearch in batches (see [Elasticsearch](/en/posts/elasticsearch-indexing-co-ban)). Index per guild so a query only touches that guild's shard. A few seconds of search lag is fine.
- **Edits and deletes**: update the row (`edited_at`, `deleted = true`) and publish `MESSAGE_UPDATE`/`MESSAGE_DELETE`. Soft delete so clients with history open receive the event; the data is purged later per policy.
- **Attachments**: the client requests a pre-signed URL, uploads straight to object storage, and the message only holds a link. A CDN serves downloads.
- **DMs**: a DM is a "channel" with two members and reuses the whole path above; there's no guild, so fan-out looks up the session registry directly.
- **End-to-end encryption**: if E2EE is required, the server can't read content, so server-side search and content moderation become impossible. Discord doesn't use E2EE for text by default; frame it as a product trade-off.
- **Moderation**: a separate consumer scans content (spam, malicious links), off the send path so it adds no latency.
::::

## 8. Presenting it in 45 minutes

**Key idea:** spend the most time on the data model, delivery through the gateway and huge servers.

| Minutes | Step | Points to make |
| --- | --- | --- |
| 0–5 | Requirements | guilds, channels, DMs, history, presence; voice out of scope |
| 5–10 | Estimates | 35K writes/s, 700K deliveries/s, 10M connections, 1 PB/year |
| 10–17 | API + data model | REST to send + WebSocket to receive, `messages` table with buckets, Snowflake |
| 17–27 | Send and deliver path | nonce, QUORUM write, Kafka by guild, guild service, gateway |
| 27–37 | Huge servers, presence | fan-out per node, lazy presence, coalescing |
| 37–42 | Failures | gateway dies, resume, backfill with a cursor, thundering herd |
| 42–45 | Recap | three decisions: split send/receive, partition by channel + time, fan-out per node |

Diagramming tips: [URL shortener](/en/posts/thiet-ke-url-shortener).

## Remember

- [ ] Explain why the send path (REST) and receive path (WebSocket gateway) are separate.
- [ ] Write the `messages` table with a `(channel_id, bucket)` partition and explain Snowflake ids.
- [ ] Trace a message from send to the recipient's screen.
- [ ] Three techniques for a million-member server: fan-out per node, lazy presence, read coalescing.
- [ ] What the client does after losing its connection for seconds versus hours.
- [ ] Confirm a send only after the `QUORUM` write.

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
