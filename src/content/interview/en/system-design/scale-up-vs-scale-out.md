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

**Scale up** upgrades one machine; **scale out** adds machines and spreads load. Scale up is **simple** but has a ceiling; scale out is nearly unlimited but needs **stateless** services.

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

## 1. How do they compare?

Like hauling goods: buy a bigger truck (scale up) or hire more small vans (scale out).

| | Scale up | Scale out |
|---|---|---|
| How | Bigger machine | More machines |
| Code changes | None | Must be stateless |
| Limit | Finite hardware | Distributed complexity |
| Availability | One point of failure | Survives losing a node |

## 2. Why statelessness?

With sessions in each machine's RAM, the next request on another machine **loses the login**. Move sessions to **Redis** or use **JWT** so any machine can serve any request. The load balancer doesn't sync sessions.

## 3. In what order does a database scale?

1. Tune queries and indexes.
2. Scale up.
3. Read replicas, cache.
4. Shard, last, because you lose joins and shared transactions.

## Follow-up questions

- **Scalability vs performance?** Performance is how fast one request is; scalability is keeping that speed as load grows.
- **Does scaling up cause downtime?** Usually, since the machine restarts.
- **Trap:** "Scale out is always better." For strongly transactional data, scaling up stays cheaper and safer for a long time.
