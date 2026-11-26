---
title: "How do eager, cooperative and KIP-848 rebalances differ, and how do you rolling-deploy 50 pods without a lag spike?"
level: senior
access: pro
order: 210
tags: [kafka, rebalance, kip-848]
posts: [kafka-consumer-group-rebalance-va-liveness, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-consumer-group-basics, kafka-consumer-liveness-max-poll, kafka-offset-commit-strategies]
---

## Short answer

Eager: every consumer gives up all partitions and waits for a new assignment, so the whole group stops. Cooperative (incremental): only partitions that need to move are revoked, over two rebalance rounds, while other consumers keep processing. KIP-848 (the `consumer` protocol, GA in Kafka 4.0) moves assignment from a client-side leader to the group coordinator on the broker, and rebalances proceed member by member with no group-wide synchronisation barrier. A smooth rolling deploy needs cooperative or KIP-848, static membership and orderly shutdown.

## Deep dive

| | Eager | Cooperative | KIP-848 |
|---|---|---|---|
| Who assigns | Consumer leader (client) | Consumer leader | Broker coordinator |
| Revokes | Everything | Only what moves | Only what moves |
| Group-wide stop | Yes | No | No |
| Config | `RangeAssignor` | `CooperativeStickyAssignor` | `group.protocol=consumer` |

With KIP-848, consumers send heartbeats carrying their desired state; the coordinator computes a target assignment and rolls it out to each member gradually. One slow consumer no longer blocks the group, and assignors run server-side (`uniform`, `range`).

### Rolling deploy of 50 pods

- Static membership: set `group.instance.id` = pod name (StatefulSet) and a `session.timeout.ms` longer than a pod restart (e.g. 60–120 seconds). A restarted pod with the same id gets its partitions back with no rebalance.
- Cooperative/KIP-848 so each change moves only a few partitions.
- Graceful shutdown: finish the in-flight batch, commit in `onPartitionsRevoked`, close the consumer (with dynamic membership it sends LeaveGroup).
- Deploy slowly (small `maxUnavailable`), wait until the new pod is ready and has caught up before moving on.
- Watch rebalance rate and lag in time during the deploy.

## Tips & follow-ups

- Static membership trade-off: if a pod really dies, its partitions sit idle until `session.timeout.ms` expires.
- Follow-up: switching a live group from eager to cooperative? It takes two rolling bounces (add both assignors, then remove the old one).
- Senior point: mentioning KIP-848 shows you follow Kafka 4.x, but check that both clients and brokers support it.
- **Common misconception:** cooperative rebalancing has no pause at all. Partitions that move still pause while ownership changes.
