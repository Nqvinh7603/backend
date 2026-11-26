---
title: "What are the ISR, high watermark and unclean leader election, and why is Kafka durable without fsync before ACK?"
level: senior
access: pro
order: 190
tags: [kafka, isr, durability, replication]
posts: [kafka-vi-sao-nhanh-va-ben, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-producer-no-message-loss-config, why-kafka-is-fast, kafka-partition-count-sizing]
---

## Short answer

The ISR (in-sync replicas) is the set of replicas keeping up with the leader within `replica.lag.time.max.ms` (30 seconds by default). The high watermark is the highest offset written by every replica in the ISR; consumers can only read up to it. Kafka is durable through replication, not fsync: with `acks=all` and `min.insync.replicas=2`, a message sits in the page cache of at least two machines, and the chance of both losing power at once is very low. Unclean leader election lets an out-of-sync replica become leader: more availability, but data loss.

## Deep dive

### Why no fsync

Kafka lets the OS flush the page cache (it does not force `flush.messages` by default). A broker crash (process death) does not lose the page cache; only a machine power loss does. With RF=3 spread over 3 racks/AZs, losing an acknowledged message requires simultaneous power loss in several zones before a flush. Kafka 4.0 runs on KRaft, and recovery uses leader epochs to truncate a stale replica's log to match the new leader, avoiding divergence after failover.

### High watermark

```text
leader:   0 1 2 3 4 5     LEO=6
follower: 0 1 2 3         LEO=4
HW = 4 -> consumers read up to offset 3
```

If consumers could read unreplicated data and the leader then died, the new leader would lack those offsets and consumers would see data "vanish". The HW prevents that.

### Durability vs availability

| Setting | Durability | Availability |
|---|---|---|
| `min.insync.replicas=2`, RF=3 | Survives losing 1 broker with no data loss | Losing 2 brokers rejects writes |
| `unclean.leader.election.enable=true` | Can lose acknowledged messages | Partition comes back at once |
| `acks=1` | Loses data if the leader dies | Writes need only the leader |

Unclean election only suits loss-tolerant data (logs, metrics) when continuing to write matters most. For payments keep it `false` and accept the partition being offline until an ISR replica returns.

## Tips & follow-ups

- Follow-up: when does a replica drop out of the ISR? When it cannot fetch within `replica.lag.time.max.ms`, due to slow disks, GC or network.
- Senior point: monitor `UnderReplicatedPartitions` and `UnderMinIsrPartitionCount`; enable rack awareness (`broker.rack`).
- **Common misconception:** RF=3 means you can lose 2 brokers and keep writing. With `min.insync.replicas=2` you can only lose 1 and keep writing.
