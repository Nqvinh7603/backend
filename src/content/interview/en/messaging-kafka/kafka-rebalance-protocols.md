---
title: "How do eager, cooperative and KIP-848 rebalances differ, and how do you rolling-deploy 50 pods without a lag spike?"
level: senior
access: pro
order: 450
subtopic: consumer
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
---

## Short answer

**Eager** makes every consumer **give up all partitions**, so the whole group stops; **cooperative** and **KIP-848** (GA in Kafka 4.0, broker-side assignment) move **only the partitions that need to move**. A smooth rolling deploy needs a newer protocol, **static membership** and **orderly shutdown**.

```mermaid
flowchart TD
  D["Stop one pod"] --> G["Finish current batch"]
  G --> C["Commit offsets, close consumer"]
  C --> R["Pod returns, same instance id"]
  R -->|"before session.timeout.ms"| N["Gets same partitions back"]
  N -->|"lag caught up"| X["Move to next pod"]
```

**3 points to say:**

1. **Eager** stops the whole group; **cooperative** and **KIP-848** move only what is needed; KIP-848 has **the broker assign**, GA in **Kafka 4.0**.
2. **Static membership** (`group.instance.id`) avoids rebalances on restart; the cost is that a truly dead pod's partitions **sit idle until `session.timeout.ms`**.
3. **Graceful shutdown**, deploy a few pods at a time (small `maxUnavailable`), **watch lag and rebalance rate**.

## 1. How do the three protocols differ?

| Aspect | Eager | Cooperative | KIP-848 |
|---|---|---|---|
| Who assigns | Consumer leader (client) | Consumer leader | Broker coordinator |
| Revoked | Everything | Only what moves | Only what moves |
| Whole group stops | Yes | No | No |
| Config | `RangeAssignor` | `CooperativeStickyAssignor` | `group.protocol=consumer` |

With KIP-848, consumers send heartbeats with their desired state; the coordinator computes the target assignment and **pushes it to each member gradually**. A slow consumer **no longer blocks the group**; assignors run server-side (`uniform`, `range`).

## 2. How do you roll 50 pods smoothly?

1. **Static membership**: `group.instance.id` = the pod name (StatefulSet), `session.timeout.ms` longer than a pod restart (e.g. 60–120 seconds). A pod returning with the same id **gets its partitions back** with no rebalance.
2. **Cooperative/KIP-848**: each change moves few partitions.
3. **Graceful shutdown**: finish the batch, commit in `onPartitionsRevoked`, close the consumer (with dynamic membership it sends LeaveGroup).
4. **Deploy slowly** (small `maxUnavailable`); wait for each new pod to be ready and caught up on lag before the next.
5. **Watch** rebalance rate and lag-in-time during the deploy.

## 3. What does static membership trade off?

If a pod **really dies**, its partitions **sit idle** until `session.timeout.ms` expires.

## Follow-up questions

- **Switching a running group from eager to cooperative?** Two rolling bounces: add both assignors, then remove the old one.
- **What do you check before using KIP-848?** That both clients and brokers support the new protocol.
- **Trap:** "Cooperative rebalancing has no pause at all." Partitions that move still pause while ownership changes.
