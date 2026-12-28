---
title: "How do eager, cooperative and KIP-848 rebalances differ, and how do you rolling-deploy 50 pods without a lag spike?"
level: senior
access: max
order: 470
subtopic: consumer
tier: extended
tags: [kafka, rebalance, kip-848]
posts: [kafka-consumer-group-rebalance-va-liveness, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-consumer-group-basics, kafka-consumer-liveness-max-poll, kafka-offset-commit-strategies]
quiz:
  question: "A rolling deploy of 10 consumer pods uses the eager protocol without static membership. What does each pod restart do to the group?"
  options:
    - "Only that pod's partitions move, other pods keep running"
    - "Every consumer revokes all partitions, the whole group pauses each rebalance"
    - "No rebalance, because the pod comes back with the same name"
    - "The pod's partitions sit idle until `session.timeout.ms` ends"
  answer: 1
  why: "Eager makes every consumer give up all partitions before reassigning, so each restart pauses the whole group. Cooperative and KIP-848 move only what is needed; holding the slot across restarts is static membership's job."
  wrong:
    - "That is how cooperative works. Eager revokes every consumer's partitions before reassigning."
    - "The pod name means nothing to Kafka. Without `group.instance.id` the returning pod is a new member, so a rebalance still runs."
    - "Holding the slot for a returning pod is static membership's job. Without it, a stopping pod leaves the group and a rebalance starts at once."
---

## Short answer

Eager makes every consumer release all its partitions, so the whole group stops. Cooperative and KIP-848 (GA in Kafka 4.0) move only the partitions that have to move. A smooth rolling deploy also needs static membership.

```mermaid
flowchart TD
  R["One pod restarts"] --> E{"Protocol?"}
  E -->|"eager"| A["All consumers release, group stops"]
  E -->|"cooperative, KIP-848"| B["Only that pod's partitions move"]
  R -->|"static membership"| S["Seat held until session.timeout.ms"]
```

**3 points to say:**

1. Eager stops the whole group.
2. Cooperative moves only what's needed.
3. Static membership holds the seat on restart.

## 1. Eager stops the group, cooperative keeps what doesn't change

The first of 50 pods shuts down for the new version. Under eager, the other 49 must also release all their partitions and wait for a new assignment. When the new pod joins, the group stops once more, and this repeats for every pod.

Cooperative lets pods keep the partitions that don't change owner and carry on; only those of the stopped pod need a new one. KIP-848 moves partitions incrementally too, but the broker works out the assignment instead of a consumer in the group. Choose KIP-848 if both broker and client support it, otherwise `CooperativeStickyAssignor`.

## 2. Static membership for a 50-pod rolling deploy

1. Give each pod its own fixed `group.instance.id`, for example its StatefulSet pod name.
2. On `SIGTERM`, finish the current batch, commit and close the consumer.
3. Replace a few pods at a time, watching lag and the number of rebalances.

A pod that returns with the same id before `session.timeout.ms` runs out gets its old partitions back, and the other pods aren't affected.

## 3. `session.timeout.ms` decides how long partitions wait

While the seat is held, nobody reads the stopped pod's partitions. If the pod is really dead, lag grows there until the timeout ends. Measure how long a restart takes and set the timeout slightly above it. With KIP-848 this limit is set on the broker (`group.consumer.session.timeout.ms`).

## Follow-up questions

- **How do you switch a live group from eager to cooperative?** Two rolling restarts: list both assignors in the first, drop the old one in the second.
- **What does KIP-848 need?** Brokers on 4.0 or later, and `group.protocol=consumer` on the client.
- **Trap:** Cooperative still pauses something. Nobody reads a moved partition until its new owner takes over, so constant restarts still build up lag.
