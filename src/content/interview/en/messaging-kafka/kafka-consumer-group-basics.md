---
title: "How do Kafka consumer groups work, and when does a rebalance happen?"
level: junior
access: free
order: 70
tags: [kafka, consumer-group, rebalance]
posts: [kafka-consumer-group-rebalance-va-liveness, kafka-vi-sao-nhanh-va-ben, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-rebalance-protocols, kafka-consumer-liveness-max-poll, queue-vs-pubsub-push-pull]
---

## Short answer

Consumers with the same `group.id` share a topic's partitions: each partition is assigned to only one consumer in the group at a time, so the maximum number of active consumers equals the partition count. A group coordinator on a broker tracks membership; a rebalance happens when a consumer joins or leaves, when a consumer is considered dead (missed heartbeats or exceeded `max.poll.interval.ms`), or when the topic's partition count changes or a subscription pattern matches a new topic.

## Deep dive

```text
topic orders (6 partitions), group billing
  consumer A: p0, p1
  consumer B: p2, p3
  consumer C: p4, p5
  consumer D: (idle, standby)
```

- Two consumers in the same group never read the same partition; that is how Kafka keeps per-partition order.
- Different groups read independently, each with its own offsets.
- A 7th consumer on 6 partitions sits idle, so adding consumers beyond the partition count does not add throughput.

### Two different services sharing a `group.id`

A classic bug: if the email service and the analytics service share a group, each message goes to only one of them, and each loses roughly half the data. Even if they subscribe to different topics within the same group, one side's rebalance still pauses the other. Convention: one logical application = its own `group.id`.

### What a rebalance costs

With the old eager protocol every consumer revokes all partitions, stops processing, and then gets new assignments: a stop-the-world pause of seconds to tens of seconds. Cooperative rebalancing and the new KIP-848 protocol move only the partitions that need to move. Rebalances are also when duplicates appear if offsets were not committed.

## Tips & follow-ups

- Follow-up: how to reduce rebalances on deploy? `group.instance.id` (static membership) + a large enough `session.timeout.ms`, cooperative assignor.
- Senior point: track rebalance count as a metric; constant rebalancing usually means consumers process too slowly.
- **Common misconception:** more consumers always means more speed. You are capped by the partition count.
