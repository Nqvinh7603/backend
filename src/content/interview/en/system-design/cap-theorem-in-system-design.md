---
title: "What does CAP say, how does CAP's C differ from ACID's C, and what does quorum R + W > N give you?"
level: mid
access: free
order: 110
tags: [cap, consistency, distributed-systems]
posts: [nguyen-tac-scalability-performance-availability]
related: [prioritize-nfr-wallet-vs-social-network, availability-99-5-to-99-95]
---

## Short answer

CAP: during a network partition (P), a distributed system must choose between Consistency (every read sees the latest write or errors) and Availability (every live node responds). Partitions are unavoidable, so the real choice is CP or AP during a failure; without a partition you can have both. CAP's C is linearizability across replicas, while ACID's C means data satisfies business constraints.

## Deep dive

| | CP | AP |
|---|---|---|
| During partition | Rejects reads/writes on the minority side | Still answers, possibly stale |
| Examples | ZooKeeper, etcd, wallet balance | Cassandra (default), DNS, feeds, carts |
| Cost | Temporary loss of availability | Conflicts reconciled later |

PACELC adds the more practical part: Else (no partition), you still trade Latency for Consistency. Synchronous replication to another region gives consistency but adds tens of ms to every write.

Quorum in Dynamo/Cassandra-style systems: N replicas, a write waits for W acknowledgements, a read asks R nodes. If R + W > N, read and write sets always overlap in at least one node, so a read sees the latest write (provided versions/clocks resolve correctly). N = 3, W = 2, R = 2 is common (`QUORUM`): it survives losing one node and still reads and writes. W = 1, R = 1 is fastest but only eventually consistent.

ACID consistency is the job of the database and the application: constraints, foreign keys, `CHECK (balance >= 0)`. A system can be linearizable and still violate business rules, and vice versa.

## Tips & follow-ups

- Don't say "pick 2 of 3"; say "when a partition happens, choose C or A per flow".
- Senior signal: one system chooses differently per data: balances CP, transaction history or notifications AP.
- Follow-up: "Does quorum guarantee strict linearizability?" Not quite: sloppy quorums, hinted handoff and last-write-wins with clock skew break it.
- **Common misconception:** CA systems exist in a distributed setting. Only a single node is CA; once there is a network, you must tolerate P.
