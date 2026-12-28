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

Don't run one `UPDATE` per like, because every request fights over the lock on the same row. Merge likes for a few seconds, `INCRBY` into Redis, and write to the DB periodically.

```mermaid
flowchart TD
  L["Like events"] --> K["Kafka, keyed by postId"]
  K --> G["Consumer merges 1–5 s"]
  G -->|"INCRBY n"| R["Redis counter"]
  R -->|"periodic job"| D["DB, durable source"]
```

**3 points to say:**

1. One locked row jams at a few thousand updates per second.
2. Split a very hot key into sub-counters.
3. "Who liked" is exact; "how many" may lag.

## 1. `UPDATE likes = likes + 1` jams on the row lock

`UPDATE posts SET likes = likes + 1 WHERE id = 42` works well at a few likes per second. When a viral post gets 50,000 likes per second, all 50,000 statements queue for the lock on row 42. Adding pods doesn't help.

## 2. Turning 100,000 likes into one `INCRBY`

Likes go to Kafka keyed by `postId`, so every like for post 42 reaches the same consumer. It adds them up for 2 seconds and calls `INCRBY likes:42 100000`, one command in place of 100,000. A periodic job writes the total to the DB.

If every request runs `INCR` on Redis directly, a viral post lands entirely on one node. Then split the key into `likes:42:0` through `likes:42:15`, write to a random one and add them up on read. Don't write `{42}`: Redis Cluster treats it as a hash tag and sends all 16 keys to one node.

## 3. Storing "who liked" and "how many viewers" separately

Whether a user has liked the post must be exactly right, so keep it in the DB with a unique `(user_id, post_id)`. The total comes from Redis and may be a few seconds behind. For distinct viewers use HyperLogLog: at most 12 KB per post, with an error of about 0.81%.

## Follow-up questions

- **What if Redis loses data?** Take the total from the DB and resume Kafka from the offset saved with that total, so nothing is counted twice.
- **Unread notifications for 10 million users?** Store the shared notification once and keep only `last_read_id` per user; the unread count is the number of notifications with a higher id.
- **Trap:** Adding cluster nodes to rescue one hot key. The key still lives on one node, so its load stays the same.
