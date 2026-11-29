---
title: "How do eager, cooperative and KIP-848 rebalances differ, and how do you rolling-deploy 50 pods without a lag spike?"
level: senior
access: pro
order: 450
subtopic: consumer
tags: [kafka, rebalance, kip-848]
posts: [kafka-consumer-group-rebalance-va-liveness, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-consumer-group-basics, kafka-consumer-liveness-max-poll, kafka-offset-commit-strategies]
---

## Short answer

**Eager**: every consumer **drops all its partitions** and waits for a new assignment, so **the whole group stops**. **Cooperative** (incremental): only the partitions **that must move** are revoked, over two rebalance rounds, while other consumers keep working. **KIP-848** (the `consumer` protocol, GA in Kafka 4.0) moves assignment from a client leader to **the group coordinator on the broker**, and rebalances proceed step by step per member. Smooth rolling deploys need cooperative or KIP-848, **static membership** and **orderly shutdown**.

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

## Summary

- Eager stops the whole group; cooperative and KIP-848 move only what's needed.
- KIP-848: broker-side assignment, GA in Kafka 4.0.
- Static membership avoids rebalances on restart.
- Graceful shutdown: commit in `onPartitionsRevoked`.
- Deploy slowly, watch lag.

## Follow-up questions

- **Switching a running group from eager to cooperative?** Two rolling bounces: add both assignors, then remove the old one.
- **What do you check before using KIP-848?** That both clients and brokers support the new protocol.
- **Trap:** "Cooperative rebalancing has no pause at all." Partitions that move still pause while ownership changes.
