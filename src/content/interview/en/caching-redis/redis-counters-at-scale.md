---
title: "How would you design a like/view counter for millions of QPS?"
level: senior
access: max
order: 470
subtopic: redis-patterns
tier: extended
tags: [counter, system-design, write-back]
posts: [cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [cache-write-strategies, redis-latency-hot-key-big-key, redis-use-cases-data-structures]
quiz:
  question: "A viral post gets 50,000 likes/second, and each like runs `UPDATE posts SET likes = likes + 1 WHERE id = ?`. What is the main bottleneck?"
  options:
    - "The index on the `likes` column is rebuilt every time"
    - "Each query does a full table scan and drains the connection pool"
    - "The disk fills up because each like inserts a new row"
    - "Every request fights for the row lock on the same row"
  answer: 3
  why: "Every update queues on one row's lock, so throughput is stuck at a few hundred to a few thousand per second. The fix is aggregation: batch a few seconds, `INCRBY` into Redis, flush to the DB periodically."
  wrong:
    - "Index upkeep is only extra cost per write. Without the index, 50,000 updates still queue on one row."
    - "`WHERE id = ?` looks up the primary key and touches one row; it does not scan the table."
    - "`UPDATE` changes the post's existing row; it does not insert a row per like."
---

## Short answer

**Do not count with `UPDATE ... SET count = count + 1`**: every request fights over the lock of **the same row**. **Batch it**: merge for a few seconds, `INCRBY` into Redis, write to the DB periodically.

```mermaid
flowchart TD
  L["Like events"] --> K["Kafka, keyed by postId"]
  K --> G["Consumer merges 1–5 s"]
  G -->|"INCRBY n"| R["Redis counter"]
  R -->|"periodic job"| D["DB, durable source"]
```

**3 points to say:**

1. One locked row jams at a few thousand updates per second.
2. Split a very hot key into several sub-counters.
3. "Who liked" is exact; "how many" may lag.

## 1. How do you count under heavy load?

Like counting votes: each table counts its own pile and reports a total; nobody runs to the board for every single ballot.

1. Likes go to Kafka, keyed by `postId`.
2. A consumer merges by `postId` for a few seconds, then `INCRBY post:{id}:likes n`.
3. For a viral post use `likes:{id}:0..N-1`; write to a random one and add them up on read.
4. A periodic job writes the total to the DB.

## 2. Where does each question live?

| Question | Stored in | Accuracy |
|---|---|---|
| Has this user liked it | DB, unique `(user_id, post_id)` | exact |
| Total likes | Redis + DB | a few seconds behind |
| Distinct viewers | HyperLogLog, 12 KB | ~0.81% error |

## 3. Unread notifications for 10 million users?

Do not write 10 million rows. Store the shared notification once; each user only keeps `last_read_id`. The unread count is the number of notifications with a higher id.

## Follow-up questions

- **What if Redis loses data?** Rebuild from the DB and replay Kafka from the last written point; that write must be safe to repeat without double counting.
- **Must the displayed number be exact?** Usually not; 5 seconds of lag is fine.
- **Trap:** "Redis `INCR` is enough at any scale." One hot key still lands on one node.
