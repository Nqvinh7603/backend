---
title: "AWS RDS, Aurora and DynamoDB: managed databases for a Spring Boot service"
description: "What RDS manages and what it doesn't, Multi-AZ versus read replicas, backups and point-in-time restore, parameter groups, connection limits and RDS Proxy with HikariCP, Aurora in brief; DynamoDB with partition keys, sort keys, capacity modes, GSIs and when to choose it over RDS; ElastiCache in one paragraph."
date: 2026-11-20
area: devops-tooling
level: mid
kind: concept
series: backend-advanced
tags: [aws, rds, aurora, dynamodb, database, spring-boot]
---

"Which database do you use on AWS, and how do you set it up so you don't lose data?" is almost guaranteed when the job description mentions AWS. This post covers RDS, Aurora, DynamoDB and the places where a Spring Boot service trips when connecting to them.

:::summary
- **RDS** is MySQL/PostgreSQL operated by AWS: patching, backups, failover. Schema, queries and connection counts are still yours.
- **Multi-AZ** is for **availability**: a synchronous standby in another AZ with automatic failover. **Read replicas** are for **read scaling**: asynchronous, with lag.
- Automated backups allow restoring to any point in time (PITR), always into a **new instance**.
- `max_connections` depends on instance RAM: the pools of all app instances together must stay below it.
- **Aurora**: MySQL/PostgreSQL compatible, shared storage, fast failover, replicas with almost no lag.
- **DynamoDB**: key-value; design the table around queries you know in advance.
- Trap #1: thinking a read replica or Multi-AZ is a backup.

**Picture it:** RDS is a car lease with maintenance included: the company handles repairs and swaps the car when it breaks, but how you drive and how many people you carry is still up to you.
:::

## At a glance

```mermaid
flowchart LR
  A["Spring Boot + HikariCP"] -->|"writes and fresh reads"| P["Primary (AZ a)"]
  P -->|"synchronous"| S["Standby (AZ b), not readable"]
  P -->|"asynchronous"| R["Read replica"]
  A -->|"reads that tolerate lag"| R
  P -->|"snapshots + logs"| B["Backups in S3"]
```

::::sheet
### What RDS manages
RDS is a **managed relational database**: AWS runs the machine and the engine, you use it through an endpoint, with no SSH.

| AWS handles | Still yours |
| --- | --- |
| Setup, patching, replacing failed hosts | Schema, indexes, queries |
| Backups, failover | Connection pool, connection count |
| Basic metrics and logs | Instance size, security groups |

### Multi-AZ and read replicas
**Multi-AZ** keeps a synchronous standby for automatic failover. A **read replica** receives changes asynchronously and serves reads.

```mermaid
flowchart TD
  A["App"] --> P["Primary"]
  P -->|"synchronous"| S["Standby: failover only"]
  P -->|"asynchronous"| R["Replica: reads, with lag"]
  A -.->|"report SELECTs"| R
```

### Connecting from Spring Boot
Every connection costs database RAM, so `max_connections` is finite. **Instances × pool size** must stay below it.

```yaml
spring.datasource.hikari:
  maximum-pool-size: 10     # 8 tasks = 80 connections
  max-lifetime: 1500000     # 25 minutes
  connection-timeout: 3000  # 3 seconds
```

### DynamoDB and keys
DynamoDB is a key-value table. The **partition key** decides where an item lives; the **sort key** orders items within a partition.

| Part | Role | Example |
| --- | --- | --- |
| Partition key | Hashed to spread data | `customerId` |
| Sort key | Ordering, range filters | `createdAt` |
| GSI | Query by another key | `status` |

### RDS or DynamoDB
The default is **RDS/Aurora**. Pick DynamoDB when access patterns are simple and known, and load is very high or spiky.

- JOINs, complex transactions, reports: RDS
- Key lookups, high load, little ops: DynamoDB
- Cache, sessions, counters: ElastiCache

### Remember
- Multi-AZ for availability, read replicas for read scaling.
- PITR always creates a new instance and endpoint.
- DynamoDB: design keys from the queries.
### Interview points
- Multi-AZ vs read replica? → Synchronous for failover, asynchronous for reads.
- "Too many connections"? → Total pools exceed `max_connections`; shrink pools or RDS Proxy.
- When to use DynamoDB? → Known key-based access at high load.
### Common mistakes
- Treating a read replica or Multi-AZ as a backup.
- Reading from a replica right after a write and seeing stale data.
- Using a DynamoDB `Scan` instead of a key-based `Query`.
::::

## 1. What RDS manages and what it doesn't

**Key idea:** RDS runs a familiar engine for you (PostgreSQL, MySQL, MariaDB, Oracle, SQL Server) and takes over operating the machine. Everything about the data and how it is used stays with you.

- **AWS handles**: provisioning, OS and engine patching, backups, replacing failed hosts, failover, metrics.
- **You handle**: schema, indexes, slow queries, the connection pool, instance size, who may connect.
- **You don't get**: SSH or a true superuser; engine settings go through a parameter group (section 3).

The app connects to an **endpoint**, a DNS name; on failover that name points to the new machine. The database sits in a private subnet and its security group opens the port only to the service ([VPC](/en/posts/aws-vpc-subnet-security-group)).

## 2. Multi-AZ and read replicas: two different purposes

**Key idea:** Multi-AZ answers "what if the machine dies"; a read replica answers "what if there are too many reads".

| | Multi-AZ | Read replica |
| --- | --- | --- |
| Purpose | availability | read scaling |
| Replication | synchronous | asynchronous, with lag |
| Readable | no (single-standby deployment) | yes, through its own endpoint |
| When the primary dies | automatic failover, same endpoint | must be promoted manually |

A Multi-AZ failover typically takes 1–2 minutes; open connections drop and the app must reconnect. How replication works and how to split reads and writes in Spring is in the post on [replication and read/write splitting](/en/posts/replication-primary-replica-va-tach-doc-ghi).

:::pitfall[Reading from a read replica right after a write]{level=mid}
A user clicks "Save" and reloads the page; the SELECT lands on a replica that hasn't received the change yet, so they see old data. Lag is usually small but jumps when the primary is write-heavy. Fix: reads that must see the just-written data go to the primary; only reports and search go to the replica; watch the `ReplicaLag` metric.
:::

## 3. Backups, point-in-time restore and parameter groups

**Key idea:** RDS takes a daily snapshot and keeps the transaction logs, so you can restore to any second within the retention period (up to 35 days), into a new instance.

- **Automated backups**: daily snapshot + logs; the latest restorable time is typically about 5 minutes behind now.
- **Manual snapshots**: kept until you delete them; take one before a risky migration.
- **Parameter group**: the engine configuration (`max_connections`, slow query log). *Dynamic* parameters apply immediately, *static* ones need a reboot. The default group cannot be edited; create your own.

Multi-AZ and replicas are **not backups**: a `DELETE` without `WHERE` is replicated to both in an instant. Only PITR saves you.

## 4. Connecting from Spring Boot: HikariCP, connection limits and RDS Proxy

**Key idea:** every connection costs RAM on the database, so RDS derives `max_connections` from instance RAM. The pools of all app instances together must stay under that number, including during a deploy.

```yaml
spring:
  datasource:
    url: jdbc:postgresql://orders.abc123.ap-southeast-1.rds.amazonaws.com:5432/orders
    username: ${DB_USER}
    password: ${DB_PASSWORD}        # from Secrets Manager, never hard-coded
    hikari:
      maximum-pool-size: 10
      max-lifetime: 1500000         # 25 minutes
      connection-timeout: 3000      # wait 3 seconds, then fail
```

8 tasks × pool of 10 = 80 connections; a rolling deploy briefly running 16 tasks means 160. Sizing the pool is covered in the [HikariCP post](/en/posts/connection-pool-hikaricp); injecting the password in the [deployment post](/en/posts/aws-trien-khai-spring-boot-ecs-lambda-sqs).

**RDS Proxy** is a connection pool run by AWS between the app and the database: many app connections share a few real ones. It suits Lambda (each function instance opens its own connection) and systems with very many instances.

:::pitfall[The pools of all instances together exceed max_connections]{level=senior}
Each instance gets a pool of 30 "to be safe"; auto scaling goes from 4 to 20 instances right at peak load, 600 connections exceed the limit, and new instances fail to start with `FATAL: too many connections`. Fix: compute `max instances × pool`, leave room for deploys and admin tools; shrink the pool; if that's still not enough, add RDS Proxy.
:::

## 5. Aurora in brief

**Key idea:** Aurora is AWS's own engine, compatible with MySQL and PostgreSQL, so the app doesn't change. The difference is a storage layer shared by the whole cluster.

- Storage keeps **6 copies across 3 AZs** and grows automatically; compute instances attach to that same storage.
- Up to 15 replicas read the shared storage, so lag is very low; any replica can take over as writer on failover, usually faster than RDS Multi-AZ.
- Two endpoints: the **cluster endpoint** points to the writer, the **reader endpoint** spreads over the replicas.
- **Aurora Serverless v2** scales compute with load.

The price: Aurora usually costs more for small systems.

## 6. DynamoDB: partition key, sort key, capacity and GSIs

**Key idea:** DynamoDB is a key-value database with no instances to manage; it scales out by hashing the partition key. Only key-based queries are fast, so you design the table from the queries.

- The **partition key** (PK) is hashed to pick a partition. The optional **sort key** (SK) orders items sharing a PK.
- **Query** reads one PK and filters the SK by range: fast. **Scan** reads the whole table: slow and expensive.
- **GSI** (global secondary index): a copy of the table with a different PK/SK, to query by another attribute; updated asynchronously.
- **Capacity**: *on-demand* bills per request; *provisioned* reserves reads/writes per second, cheaper for steady load, throttled when exceeded.
- Reads are eventually consistent by default, with an option for strongly consistent reads. An item is at most 400 KB.

Example table `Orders`: PK `customerId`, SK `createdAt#orderId` answers "customer X's orders in November" with one Query. To search by `status`, add a GSI.

:::tradeoff[RDS or DynamoDB]{level=mid}
- **RDS/Aurora**: SQL, JOINs, multi-table transactions, ad-hoc queries. The price: write scaling is mostly a bigger machine, and you manage connections and instances.
- **DynamoDB**: stable latency at any scale, no instances to look after, a good match for Lambda. The price: no JOINs, and changing access patterns later is costly.
- Relational business data: RDS. Carts, sessions, ID lookups at high load: DynamoDB. General criteria are in the post on [choosing a database](/en/posts/chon-database-sql-nosql-newsql).
:::

## 7. ElastiCache in one paragraph

**Key idea:** ElastiCache is managed Redis (or Valkey, Memcached) inside your VPC, for caching and short-lived data.

AWS handles patching, replicas and failover. Use it as a cache in front of RDS, for sessions and rate limiting. Usage is no different from self-run Redis: see [cache-aside](/en/posts/cache-aside-va-invalidation) and [Redis replication and cluster](/en/posts/redis-persistence-replication-cluster).

::::deep[Going deeper: DynamoDB hot partitions and PITR creating a new instance]
:::pitfall[A low-cardinality partition key creates a hot partition]{level=senior}
With a PK such as `status` or `date`, most requests land on a few partitions. Symptom: throttling while total capacity is far from used. Fix: choose a PK with many values and even access (`customerId`, `orderId`); a low-cardinality attribute should only be a GSI key when query volume is small, or get a suffix that spreads it out.
:::

:::til[Point-in-time restore does not overwrite the running database]{level=mid}
PITR and snapshot restores always create **a new instance with a new endpoint**; the old instance keeps running with the damaged data. Steps after an accidental delete: restore to just before the incident, check the data, then either copy the lost rows back to the old instance or switch the app to the new endpoint. The new instance does not carry every setting over: check its security group and parameter group. Restore time grows with data size, so rehearse it to learn your real RTO.
:::
::::

## Exercise

**Task.** The `orders` service (Spring Boot, PostgreSQL) runs 6 ECS tasks, auto scaling up to 12. Requirements: losing one AZ loses no data; a heavy reports page must not slow down ordering; the cart needs millisecond reads and writes by `userId`. Choose the database setup and size the connection pool, assuming `max_connections` is 400.

::::deep[Solution: Multi-AZ, one read replica, a pool of 12 and a DynamoDB table for carts]
Not run on a real AWS account; this is a design based on the documentation.

1. **Availability**: RDS PostgreSQL Multi-AZ (or Aurora with a replica in another AZ). Automated backups for 7–14 days to have PITR.
2. **Reports**: one read replica; a second `DataSource` points at the replica endpoint and is used only for reads that tolerate lag.
3. **Pool**: a rolling deploy may run 24 tasks. Keep 40 connections for admin and migrations: (400 − 40) / 24 = 15, so choose `maximum-pool-size: 12`. The replica has its own limit, so the reporting pool is sized separately, say 5.
4. **Failover**: `connection-timeout` 3 seconds, `max-lifetime` 25 minutes; keep the JVM's DNS cache TTL short (`networkaddress.cache.ttl=30`) so it picks up the endpoint's new address.
5. **Cart**: a DynamoDB table `Carts`, PK `userId`, SK `productId`, on-demand, with TTL enabled to drop abandoned carts. Reading a whole cart is one Query by `userId`.

Worth verifying in a test environment: reboot with failover (`aws rds reboot-db-instance --db-instance-identifier orders --force-failover`) under load, and measure failed requests and recovery time.
::::

## Remember

- Say what RDS takes care of and what stays your job.
- Tell Multi-AZ from read replicas, and why neither is a backup.
- Compute total connections from instance count and pool size, and know when RDS Proxy is needed.
- Design a partition key and sort key for a given access pattern.

## Interview questions

:::interview[How is RDS different from installing PostgreSQL on EC2 yourself?]{level=junior}
**RDS is a managed service: AWS handles setup, patching, backups, host replacement and failover; on EC2 you do all of that yourself, in exchange for full control of the machine.**

With RDS you have no SSH and no true superuser, and you configure through parameter groups. Most teams choose RDS because operating a database is hard and risky. Self-managing only makes sense when you need an extension or setting RDS doesn't support.
:::

:::interview[What's the difference between Multi-AZ and a read replica?]{level=junior}
**Multi-AZ is a synchronously replicated standby in another AZ for automatic failover; a read replica is an asynchronous copy for scaling reads.**

The Multi-AZ standby (single-standby deployment) takes no queries; the endpoint stays the same on failover. A replica is readable through its own endpoint, lags behind, and must be promoted to become a primary. Production systems often use both.
:::

:::interview[Can a read replica replace backups?]{level=mid}
**No. A replica copies every change, including an accidental delete, within milliseconds.**

Backups protect against logical and human errors: PITR brings the data back to just before the incident, on a new instance. Replicas and Multi-AZ only protect against host or AZ failure. You need both, and you must rehearse the restore.
:::

:::interview[A service reports "too many connections" when it scales out. What do you do?]{level=mid}
**The total number of connections (instances × pool size) has exceeded the database's `max_connections`, which is derived from instance RAM.**

Look at the `DatabaseConnections` metric. Lower `maximum-pool-size` (a small pool is usually enough when queries are fast), find connections held by long transactions, and redo the maths for deploys and maximum scale. If the instance count must be large, or you use Lambda, add RDS Proxy to share connections.
:::

:::interview[When would you choose DynamoDB over RDS?]{level=mid}
**When access patterns are simple, known in advance and mostly key-based, and you need stable latency at very high or spiky load without operating instances.**

Examples: sessions, carts, device state, an idempotency-key table. Not when you need JOINs, ad-hoc reporting, transactions across many entities, or when you don't yet know how the data will be queried.
:::

:::interview[A DynamoDB table is throttled although total capacity is far from used. Why?]{level=senior}
**A hot partition: most requests hit a few partition key values, while throughput limits apply per partition.**

- Check the key distribution with CloudWatch Contributor Insights.
- Fix the design: a higher-cardinality PK, or a suffix that splits a hot key across partitions.
- A GSI with a low-cardinality PK also runs hot and throttles writes back on the base table.
- Check whether the code is doing a `Scan`.
:::

## Useful phrases for interviews

- "RDS is a managed service, but schema design and query tuning are still on us."
- "Multi-AZ is for availability; read replicas are for scaling reads."
- "Multi-AZ failover keeps the same endpoint, so the app only has to reconnect."
- "Reports go to a read replica and tolerate some replication lag."
- "A replica is not a backup: it replicates the mistake too."
- "Point-in-time restore creates a new instance with a new endpoint."
- "Instances times pool size has to stay below max_connections, even during a deploy."
- "In DynamoDB we design the keys from the access patterns, not the other way round."

---

Self-compiled notes from official documentation and hands-on practice.
