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

**Eager** makes every consumer **release all partitions**, stopping the whole group. **Cooperative** and **KIP-848** (GA in Kafka 4.0) move **only what must move**. Smooth rolling deploys also need **static membership** and graceful shutdown.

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

## 1. How do the three protocols differ?

Like a factory shift change: eager stops the whole floor to reassign machines; cooperative has only the leaving worker hand over their machine.

| | Eager | Cooperative | KIP-848 |
|---|---|---|---|
| Pause | whole group | moved partitions | moved partitions |
| Who assigns | a consumer | a consumer | the broker |

## 2. Smooth rolling deploy of 10 pods?

- Use the cooperative assignor or KIP-848.
- **Static membership** (`group.instance.id`): a pod returning with the same id causes **no rebalance**.
- **Graceful shutdown**: commit, then leave the group cleanly.
- Deploy a few pods at a time, watching lag and rebalance counts.

## 3. What does static membership cost?

If a pod really dies, its partitions **sit idle until `session.timeout.ms`**, and lag grows meanwhile. Set the timeout to just cover a restart.

## Follow-up questions

- **Switch eager to cooperative on a live group?** Two rolling bounces: add both assignors, then remove the old one.
- **What does KIP-848 need?** Client and broker both supporting the new protocol.
- **Trap:** "Cooperative rebalances never pause anything." Moved partitions still pause while ownership changes.
