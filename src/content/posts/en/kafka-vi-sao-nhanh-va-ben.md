---
title: "Why Kafka is fast and durable: the log, zero-copy, batching and replication"
description: "Kill the leader in the middle of a run and 60,640 acknowledged messages disappear without a single producer error. From there, a look at where Kafka keeps your data, why it is durable without waiting for the disk, and what makes it fast."
date: 2026-11-18
area: messaging
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [kafka, zero-copy, replication, in-sync-replicas, partitioning, consumer-group]
---

> **Kafka and message brokers** series: [1. Message brokers: four problems with request-response and how to choose a broker](/en/posts/message-broker-va-cach-chon) · **2. Why Kafka is fast and durable: the log, zero-copy, batching and replication** · [3. Tuning Kafka for your goal: throughput, latency, durability, availability](/en/posts/cau-hinh-kafka-theo-muc-tieu)

:::summary
Kafka says "got it" while the record is still in RAM. It is durable because the record already exists on another machine before that answer, provided the producer sends with `acks=all` and the topic has `min.insync.replicas=2` on three replicas. It is fast because the broker does very little per record and the producer packs hundreds of records into one request.
:::

::::sheet
### Topics, partitions, offsets and consumer groups
A topic is split into partitions, each an **append-only log** copied to several brokers. Kafka is built for high throughput rather than the lowest latency.

- Each record has an offset, can't be edited and isn't deleted on read
- One replica is the leader, the others are followers
- A consumer group stores just one offset per partition
- KRaft manages metadata; Kafka 4.0 dropped ZooKeeper

### Sequential writes and the page cache make brokers fast
The broker appends to the end of a file and answers while the data is still in the page cache.

| Technique | Why it's fast |
| --- | --- |
| Append-only log | Sequential disk writes, no B-tree updates |
| Zero-copy `sendfile` | No copy through application memory |
| Page cache, no fsync | ACK doesn't wait for the disk |
| Offsets only | Extra consumer groups cost almost nothing |

### Zero-copy sends data with sendfile
Batches on disk are already in the network format, so they go straight from the page cache to the network card. TLS or recompression on the broker turns **zero-copy** off.

```mermaid
flowchart TD
  D["Disk"] --> PC["Page cache"]
  PC -->|"normal path"| U["Application buffer"]
  U --> S["Socket buffer"]
  S --> N["Network card"]
  PC -->|"sendfile"| N
```

### The producer batches, compresses and picks partitions by key
Fewer requests mean higher throughput. The producer batches records, compresses whole batches (JSON often shrinks 3–10x) and hashes the key to pick a partition.

```java
props.put("acks", "all");
props.put("enable.idempotence", "true");
props.put("linger.ms", "5");
props.put("compression.type", "lz4");
// same key → same partition → ordering kept
producer.send(new ProducerRecord<>(
    "payments", accountId, json), callback);
```

### The partition count limits how many consumers run in parallel
Within a group, each partition goes to only one consumer. Kafka keeps order only inside a partition.

```mermaid
flowchart TD
  P0["P0"] --> C1["Consumer 1"]
  P1["P1"] --> C1
  P2["P2"] --> C2["Consumer 2"]
  P3["P3"] --> C2
  P4["P4"] --> C3["Consumer 3"]
```

### Replication, the ISR and acks=all make Kafka durable
The **ISR** is the set of replicas keeping up with the leader. With three replicas, `min.insync.replicas=2` and `acks=all`, a record is on at least two machines before the ACK.

| `acks` | Leader ACKs when | Data lost when |
| --- | --- | --- |
| `0` | Waits for nothing | Any failure |
| `1` | Leader has written it | Leader dies before followers copy it |
| `all` | Every ISR replica has it | Every ISR replica is lost |

### Remember
- The producer waits a few ms to fill a batch, which raises throughput.
- Consumers read only up to the **high watermark**, which every ISR replica has reached.
- Adding partitions moves keys, and you can't remove them later.
- The idempotent producer prevents duplicates and reordering on retry.
### Interview points
- Why is Kafka durable without fsync? → The record is on several brokers before the ACK.
- How does Kafka keep order? → Only within a partition; the same key goes to the same partition.
- What is unclean leader election? → A replica outside the ISR becomes leader, which can lose data.
### Common mistakes
- One service sends with `acks=1`, so the topic's `min.insync.replicas=2` doesn't protect it.
- Blaming the network for a `TimeoutException` caused by too few ISR replicas.
- Setting `log.flush.interval.messages=1` cuts throughput sharply, and a failed disk still loses data.
::::

::::lab
**Task:** Two plain Java programs with `kafka-clients` (Phase 3): measure producer throughput across `linger.ms`, `batch.size` and compression; kill the leader mid-send, count lost and duplicated messages.

**Write yourself:** `ProducerBench`, `DurabilityCheck` · **Agent may help with:** a 3-node KRaft compose (about 1 GB of RAM), the kill/pause script.

1. Start the 3-broker cluster; create topic `bench` with 3 partitions, RF 3, `min.insync.replicas=2`.
2. Send 200,000 JSON events with four settings; print records/s, `batch-size-avg`, `request-total`, compression ratio.
3. Create a 1-partition topic; send 300,000 numbered messages at 20,000/s, `docker kill` the leader after 4 seconds.
4. Read back from the start and count: acked but missing is lost, present twice is a duplicate.
5. Repeat, `docker pause` both followers for 3 seconds before the kill; compare `acks=1` with `acks=all` + idempotence.

### What you should see
```text
variant                         records/s     MB/s  batch avg  requests    ratio
linger=0 batch=16KB none            54895      9.5      16308      2281     1.00
linger=10 batch=64KB none          197032     34.0      65300       575     1.00
linger=10 batch=64KB lz4           242834     41.9      26814       339     0.24
linger=10 batch=64KB zstd          585043    101.0      23809       214     0.14
== acks=1, followers stalled 3s: 300000 messages at 20000/s, kill the leader after 4 s
in topic=239360  LOST(acked, missing)=60640  DUPLICATES=0  unacked-but-stored=0
== acks=all, followers stalled 3s: 300000 messages at 20000/s, kill the leader after 4 s
in topic=300000  LOST(acked, missing)=0  DUPLICATES=0  unacked-but-stored=0
```

### Break it
Killing only (step 3) lost nothing for either `acks`: followers on the same machine keep up too fast, so step 5 makes them fall behind. Keep `acks=all`, turn off `enable.idempotence`, then kill: 0 lost, 115 duplicates.

### Questions the agent asks you
- `acks=1` lost 60,640 messages and the producer reported no error: why?
- Why could a follower paused for 3 seconds still be elected leader?
- Another run gave 23,618 records/s for the first row: how do you measure so you can trust it?
::::

Try this on a cluster of three brokers. A producer sends 300,000 messages with `acks=1`, 20,000 a second. Pause the two followers for 3 seconds, then kill the leader. Read the topic from the beginning and 60,640 messages are missing. Every one of them had been acknowledged, and the producer reported no error at all.

Switch to `acks=all`, repeat exactly the same steps, and nothing is missing. To see why, you need to know where a record is at the moment the broker says "got it".

## The broker acks while the record is still in the page cache

Each partition is a log file that only grows at the end. The broker writes the record to the page cache, the RAM the operating system uses to buffer files, and answers straight away. It doesn't call `fsync` to force the data onto the disk; the operating system does that later on its own.

So when one broker loses power, whatever had not reached the disk is gone. Kafka accepts this and makes up for it with copies on other machines.

## Sequential writes, zero-copy and batching make Kafka fast

Appending to the end of a file is the cheapest way to write to a disk. Reading is cheap as well. Data on disk is already in the format that goes over the network, so the broker asks the operating system to move it straight from the page cache to the network card with `sendfile`, without copying it through its own memory. This is called zero-copy, and it stops working with TLS because the broker has to encrypt the data itself. When a consumer has read something, the broker doesn't delete or mark anything, it only remembers one offset per group and partition. An extra group costs almost nothing.

The rest happens in the producer. In the lab above, sending 16 KB batches immediately gave 54,895 records a second. Letting the producer wait up to 10 ms to fill 64 KB batches and compressing them with `zstd` gave 585,043. The price is that each record may wait a few extra milliseconds. So when people say Kafka is fast, take it to mean that it carries a lot. For a single message, other systems get there sooner.

## Replication, the ISR and acks=all make Kafka durable

Each partition has a leader that takes the writes and followers that copy it. The replicas that are keeping up are called the ISR (in-sync replicas). Fall behind for more than 30 seconds and a replica is taken off the list.

```mermaid
flowchart TB
  P["Producer: batch, compress, key"] --> L["Leader: append to the page cache"]
  L --> F["Followers fetch: ISR"]
  F --> HW["High watermark advances, ACK"]
  L -->|"sendfile"| C["Consumer reads by offset"]
```

With `acks=1`, the leader answers as soon as it has written its own copy. In the experiment, the followers had been paused for only 3 seconds, so they still counted as keeping up. The leader died, one of them took over, and every record it had not copied yet was lost.

With `acks=all`, the leader waits until every replica in the ISR has the record. Data can still be lost in one case: the ISR can shrink to just the leader, and then "every replica" is one machine. `min.insync.replicas=2` prevents this, because the broker refuses the write when the ISR has fewer than two machines. Three replicas with a minimum of two let you lose one machine and keep writing. Lose two and the partition stops taking writes. For data about money, refusing a write is better than accepting it and losing it.

Consumers, too, can only read up to the point that every in-sync replica has reached, called the high watermark. That way they never process a record that later disappears.

The setting `unclean.leader.election.enable` removes these guarantees. Turn it on and a replica that has fallen behind may become leader, so the topic comes back sooner and loses whatever that replica lacks. It is off by default. I only turn it on for data like clicks.

## Configuring a payments producer with acks=all and idempotence

```java
var props = new Properties();
props.put(ProducerConfig.BOOTSTRAP_SERVERS_CONFIG, "kafka-1:9092,kafka-2:9092");
props.put(ProducerConfig.ACKS_CONFIG, "all");                 // wait for every ISR replica
props.put(ProducerConfig.ENABLE_IDEMPOTENCE_CONFIG, true);    // retries don't duplicate or reorder
props.put(ProducerConfig.LINGER_MS_CONFIG, 10);
props.put(ProducerConfig.COMPRESSION_TYPE_CONFIG, "lz4");
props.put(ProducerConfig.DELIVERY_TIMEOUT_MS_CONFIG, 60_000);

try (var producer = new KafkaProducer<String, String>(props, new StringSerializer(), new StringSerializer())) {
    var record = new ProducerRecord<>("payments", "acc-42", "{\"type\":\"TOPUP\",\"amount\":200000}");
    producer.send(record, (meta, ex) -> {
        if (ex != null) log.error("publish failed", ex);   // alert, or let the outbox resend
        else log.info("partition={} offset={}", meta.partition(), meta.offset());
    });
}
// 3 records with key acc-42: same partition, increasing offsets
```

`send` is asynchronous, so errors only appear in the callback. Leave it empty and you lose messages without anyone knowing. The other thing people miss is that `acks` belongs to each producer. Even when the topic has `min.insync.replicas=2`, another service writing to it with `acks=1` is accepted right away and gets no protection.

The key here is the account id. Kafka only keeps order within a partition, and the same key goes to the same partition. The partition is a hash of the key modulo the number of partitions, so going from 3 to 6 can move `acc-42` somewhere else. Its new events may then be processed before old ones still sitting in the previous partition. For topics with keys, create spare partitions at the start, because you can't reduce the number later.

## Exercises

### Exercise 1: One service writes to `payments` with `acks=1`

Topic `payments` has `replication.factor=3` and `min.insync.replicas=2`. The AI reports "durability configured". The `billing` service uses `acks=all`. The `refund` service was written later from an old template and still has `acks=1`. Is `refund`'s data durable? Find a way to prove it, then fix it.

::::deep[Solution to Exercise 1]
No. `min.insync.replicas` is only checked when the producer sends with `acks=all`. `refund` gets its ack as soon as the leader has written to the page cache, whether or not the followers have the record.

Prove it on a three-broker cluster: let `refund` send 300,000 records, freeze both followers with `docker pause`, kill the leader and count again. Tens of thousands of records will be missing while the producer reports nothing.

Change `refund` to `acks=all` and turn on idempotence. Then scan the config of every service that writes to this topic, because any service you miss can still lose its data.
::::

### Exercise 2: `NotEnoughReplicasException` when one broker restarts

During a rolling restart, when broker 2 goes down, `acks=all` producers on `payments` report `TimeoutException` in large numbers. The broker logs show `NotEnoughReplicasException`. The topic has three replicas and `min.insync.replicas=3`. Why, what do you do in the first 15 minutes, and what is the real fix?

::::deep[Solution to Exercise 2]
The minimum equals the number of replicas, so with one broker away the ISR is 2, which is less than 3, and every `acks=all` write is refused. The producer keeps retrying until `delivery.timeout.ms` runs out, so the application only sees a timeout.

In the first 15 minutes, wait for broker 2 to rejoin the ISR. If it can't come back, lower the topic's `min.insync.replicas` to 2 for now with `kafka-configs --alter`.

The real fix is to keep it at 2 with three replicas. One broker can be away, writes continue, and acknowledged records stay safe. Add an alert on `UnderMinIsrPartitionCount`.
::::

## Useful phrases for interviews

- "Kafka isn't low-latency by design; it trades a few milliseconds of latency for throughput."
- "Each partition is an append-only log, so both reads and writes are sequential."
- "The broker acks from the page cache without fsync; durability comes from having the record on several machines."
- "For payment topics I'd use replication factor three, `min.insync.replicas` two, and `acks=all` on every producer."
- "`min.insync.replicas` is ignored for `acks=1`, so it only protects producers that ask for it."
- "We key by account id so all events for an account land in one partition and stay ordered."
- "Adding partitions remaps keys, so we size the topic for two years of growth up front."
- "With TLS, zero-copy is off, so we budget extra broker CPU."
