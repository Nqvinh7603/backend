---
title: "What is the difference between scaling up and scaling out? When do you choose each?"
level: junior
access: pro
order: 410
subtopic: scale-reliability
tags: [scalability]
posts: [nguyen-tac-scalability-performance-availability]
related: [p99-latency-vs-average, overload-protection-traffic-spike]
quiz:
  question: "An app keeps sessions in each instance's RAM. To scale out behind a load balancer, what must change first?"
  options:
    - "Move sessions to Redis or use JWT so the app is stateless"
    - "Add RAM to each machine so it can hold more sessions"
    - "Nothing, the load balancer syncs sessions itself"
    - "Shard the database first, then add app instances"
  answer: 0
  why: "Scaling out needs any instance to serve any request, so state must leave each machine's RAM. Adding RAM is scaling up, and a load balancer does not sync sessions between machines."
  wrong:
    - "That is scaling up. Sessions still live per machine, so a request landing elsewhere loses its login."
    - "A load balancer only forwards requests. At best it pins a client to one machine; it never copies sessions across."
    - "Sharding solves an oversized DB; it has nothing to do with sessions held in the app's RAM."
---

## Short answer

Scaling up means a bigger machine: simple, but it has a ceiling. Scaling out means more machines sharing the load: it goes further, but the app must be stateless.

```mermaid
flowchart TD
  A["Stateless app tier"] -->|"scale out early"| N["Add instances behind LB"]
  D["Database"] --> Q["Tune queries, indexes"]
  Q --> U["Scale up"]
  U --> R["Read replicas, cache"]
  R --> S["Shard last"]
```

**3 points to say:**

1. Scale up has a ceiling, still one point of failure.
2. Scale out needs statelessness.
3. Apps scale out early, the DB scales up longest.

## 1. One 16-core machine or four 4-core machines

At peak hour the CPU of a 4-core machine sits at 100%. Moving to 16 cores leaves the code untouched, but machine sizes run out, and if that machine fails the whole system stops.

Four 4-core machines behind a load balancer also give you 16 cores, and losing one leaves three. In return you take on distributed-system problems such as sessions and jobs that run twice. For the app tier, choose this early.

## 2. Sessions in RAM get in the way of scaling out

A user logs in on machine A and the next request lands on machine B. B doesn't have that session, so it asks them to log in again. The load balancer only forwards requests; it doesn't copy sessions between machines. Move sessions to Redis or use JWT and the app becomes stateless, so any machine can serve any request.

## 3. The order for scaling a database

A database holds the data, so it is harder to multiply than an app. Follow this order and stop as soon as a step is enough:

1. Tune queries, add indexes.
2. Scale up.
3. Add read replicas and a cache for read load.
4. Shard, last, because you lose joins and shared transactions across shards.

## Follow-up questions

- **How does scalability differ from performance?** Performance is how fast one request is. Scalability is keeping that speed as load grows.
- **Does scaling up cause downtime?** Usually, because the machine has to restart or be replaced.
- **Trap:** Sharding early because scaling out sounds better costs you shared transactions, while one powerful DB can carry the load for a very long time.
