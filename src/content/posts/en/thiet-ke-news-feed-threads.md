---
title: "Designing a Threads-style news feed: push, pull, hybrid and celebrities"
description: "An account with 100 million followers publishes a post. Where should the system copy it? From one SQL query to prepared inboxes, leaving celebrities out, and two small bugs that slip into feed-reading code."
date: 2026-11-18
area: system-design
level: senior
access: pro_only
kind: practice
series: system-design
tags: [news-feed, fan-out, case-study, scylladb, redis, kafka]
---

:::summary
Building a feed means choosing to pay when writing or when reading. The usual design copies post ids into each follower's inbox ahead of time, but skips accounts with too many followers and merges their posts in at read time. People who haven't opened the app for a while don't need copies either, which cuts the writes about five times.
:::

::::sheet
### News feed requirements and load estimates
The feed is newest first, loads in under 100 ms and may lag a few seconds. The most expensive part is **fan-out**, copying each post to every follower.

| Quantity | Estimate |
| --- | --- |
| Posts | ~580/s (50M/day) |
| Feed reads | ~6K/s, peak ~30K |
| Fan-out if push-only | ~116K writes/s |
| 5-year storage | ~270 TB at 3 KB/post, before replicas |

### Push versus pull for building a feed
**Push** copies the post id into every follower's inbox at write time. **Pull** gathers posts from the people you follow at read time.

| | Push | Pull |
| --- | --- | --- |
| Reading the feed | Very fast, reads one inbox | Slow, merges N outboxes |
| Posting | Costly, writes to every follower | Cheap, one write |
| Celebrity | 100M writes for one post | Still one write |

### Hybrid push and pull for celebrities
Regular users' posts are pushed. Accounts with over 100K followers keep theirs in a separate cache, merged at read time. The feed stores only ids and gets content from cache (**hydrating**).

```mermaid
flowchart TD
  A["Author posts"] --> K["Kafka post-created"]
  K --> FB["Feed builder"]
  FB -->|"regular author"| IN[("Inbox in Redis")]
  FB -.->|celebrity| CC[("Celebrity post cache")]
  R["Reader opens feed"] --> FS["Feed service"]
  FS --> IN
  FS --> CC
  FS --> H["Merge 20 ids, hydrate"]
```

### Push only to active users
Copying posts to people who never open the app is a waste. If only 20% of followers are active, writes drop from 116K to 23K per second.

- Opening the app sends a heartbeat, deduplicated by `SET ... NX EX 86400`
- The day's first heartbeat emits a `user-status` event
- Stop pushing after 7 silent days
- When they return, build the feed once by pull

### Counting likes on a viral post with Kafka and Redis
Each like is one row keyed by `(post_id, user_id)`, so nothing counts twice. Events go through Kafka and are batched before reaching Redis.

- Collect for 1 second, then call `HINCRBY ... likes 37` once
- 50K likes/s on one post become a few commands
- Split a key that stays hot into N sub-keys
- Copy the counts to the database periodically

### Remember
- Push reads cheaply and writes expensively, pull is the opposite, so go hybrid.
- The feed stores ids and fetches content on read.
- Paginate with a cursor, not an offset.
- Keep the celebrity threshold in config, measure, then tune.
### Interview points
- What if a celebrity with 100M followers posts? → No fan-out; followers pull at read time.
- Why a cursor over an offset? → New posts at the top make offsets repeat.
- How do you count 50K likes/s? → Batch through Kafka before writing Redis.
### Common mistakes
- Building a large feed with a SQL `JOIN`, which never gets under 100 ms.
- Running `UPDATE ... likes = likes + 1`, so every request waits for one row lock.
- Forgetting to trim inboxes or set a TTL, so memory fills up.
::::

An account with 100 million followers has just posted a photo. Copy the post into every follower's feed and one tap becomes 100 million writes. Copy nothing, and everyone who opens the app has to collect posts from all the people they follow. The whole news feed question is about whether to do that work when a post is written or when the feed is read.

## From a SQL JOIN to push (fan-out on write)

The simplest version joins follows with posts, sorts by time and takes 20 rows. A small app should use exactly that. Once the posts table has a few billion rows and a person follows 500 accounts, the query can't get under 100 ms, and at rush hour there are 30,000 feed opens per second.

The alternative is to prepare the feed in advance. Everyone gets an inbox in Redis that holds only post ids. When someone posts, the system drops the id into each follower's inbox, and opening the app reads a single inbox. This is called push, or fan-out on write. Collecting posts at read time is called pull.

The drawback of push is the number of writes. With 50 million posts a day and 200 followers on average, that is 580 new posts per second but 116,000 inbox writes. It's a big number but a steady one, and Redis spread over several nodes can carry it. Push is only overloaded by accounts with tens of millions of followers.

## Hybrid model: push for regular users, pull for celebrities

When an author has more than 100,000 followers, the system stops copying their post ids into inboxes and keeps their posts in a separate cache. An ordinary person follows only a few dozen accounts that size, so reading a few dozen short lists and merging them when the feed opens is affordable.

```mermaid
flowchart LR
  A["Author posts"] --> K["Kafka: post-created"]
  K --> FB["Feed builder"]
  FB -- "regular user: push" --> IN[("Redis inbox<br/>200 ids")]
  FB -- "celebrity: no fan-out" --> CC[("Celebrity post cache")]
  R["Read feed"] --> IN
  R --> CC
  R --> H["Merge, hydrate"]
```

Keep the 100,000 in configuration. Measure how long one post takes to reach every inbox, then tune it so that stays under 5 seconds.

After the merge you have 20 post ids. Only now do you fetch the text, the author's name and the like count from cache with one `MGET`, a step often called hydrating. Because inboxes hold only ids, editing or deleting a post touches one place. The whole read path takes about 2 ms for the inbox, 5 ms for the celebrities and 10 ms for the content.

```java
List<Long> feed(long userId, long cursor, int limit) {
    // scores are doubles and round away the last bits of a Snowflake: read up to cursor, then keep id < cursor
    List<Long> inbox = redis.zrevrangeByScore("feed:" + userId, cursor, 0, 200);
    List<List<Long>> sources = new ArrayList<>(List.of(inbox));
    for (long celeb : follows.celebritiesOf(userId))      // usually a few dozen
        sources.add(recentPosts.of(celeb, cursor));
    return kWayMerge(sources, cursor, limit);             // keeps only id < cursor; bigger means newer
}

void onPostCreated(Post p) {
    if (followerCount(p.authorId()) > CELEBRITY_THRESHOLD) return;
    for (List<Long> page : followers.pagesOf(p.authorId(), 1_000))
        for (long f : activeOnly(page)) {
            redis.zadd("feed:" + f, p.id(), p.id());      // a Kafka redelivery creates no duplicate
            redis.zremrangeByRank("feed:" + f, 0, -201);  // keep only the newest 200
        }
}
```

Two spots here look right at a glance and go wrong when you run them. Many people write `cursor - 1` to get the next page. Sorted set scores are `double`s, exact only up to 53 bits, and a Snowflake is longer than that. Subtracting 1 rounds back to the same number, and the last post of one page shows up again at the top of the next. The other one is forgetting to trim the inbox: a few months later Redis is full and nobody knows why.

For paging, use the post id as the marker as above and avoid `offset`. If a new post lands on top while someone is scrolling, everything shifts by one row and they see a post twice.

## Push only to active users

Many accounts go a whole week without opening the app. If only 20% of followers are active, filtering before copying takes 116,000 writes down to 23,000. Stop copying after 7 quiet days. When the person returns, build their feed once by pulling, which makes that first open a little slower.

The filter saves RAM too. 200 ids × 8 bytes × 50 million people is 80 GB, but that counts only the post ids. Past 128 elements Redis switches a sorted set to another structure that costs several times more, so fill one inbox and measure it with `MEMORY USAGE` before you quote a number of machines.

If the interview question is an internal network with a few thousand people, just say you'd choose pull. There is less to operate, and the interviewer sees that you know when inboxes aren't needed yet.

## Exercises

### Exercise 1: Push or pull when the feed must load in 100 ms

People follow 500 accounts on average, the feed must load in under 100 ms, and the peak is 30,000 opens per second. The AI concludes "choose pull, writes are cheap and it scales easily". What do you say?

::::deep[Solution to Exercise 1]
Each feed open means 500 reads plus a merge. Times 30,000 opens, that is 15 million reads per second, and 100 ms is out of reach.

Pushing everything overloads the system on the account with 100 million followers. Choose the mix: copy for authors under the threshold, pull the few dozen big accounts each person follows, and copy only to active people. The AI is right when the app is small or people follow only a few accounts.
::::

### Exercise 2: Lock contention on a like counter at 50,000 likes/s

The counter is `UPDATE posts SET likes = likes + 1`. The like API has a p99 of 4 seconds and the database shows thousands of lock waits. Find the cause and fix it.

::::deep[Solution to Exercise 2]
Every like changes the same row, so they all queue for the same lock.

Store each like as a row in `reactions (post_id, user_id)`, so one person can't like twice, and publish an event to Kafka. A counting service collects for one second and adds once: `HINCRBY post:counters:{id} likes 50000`. If that key is still hot, split it into `likes:{id}:0` to `likes:{id}:15` and add them up when reading. Copy the number back to the database now and then. Nobody minds a like count that is a few seconds late.
::::

A good one to practise next is the [chat system](https://steelreed.com/en/posts/thiet-ke-he-thong-chat-discord/), where a few seconds late is not acceptable.

## Useful phrases for interviews

- "Before drawing anything, which posts do users actually care about?"
- "The real cost here is fan-out: ten billion inbox writes a day if we push everything."
- "Push makes reads cheap and writes expensive; pull is the opposite."
- "I'd go hybrid: push for regular users, pull for celebrities, and merge at read time."
- "The feed only stores ids; we hydrate them from the post cache."
- "We only fan out to users who've been active in the last seven days."
- "A returning user has a cold start, so we build their first feed by pulling."
- "I'd use cursor-based pagination so new posts don't cause duplicates."
- "Like counts are batched before they hit Redis, so a viral post doesn't create a hot key."
- "A few seconds of delay in the feed is acceptable, so eventual consistency is fine."
