---
title: "Data Modeling & Scaling"
description: "Normalization, keys and constraints, schemas for real-world problems, replication, partitioning, sharding, Elasticsearch and choosing NoSQL."
order: 105
concise: true
subtopics:
  - id: schema-basics
    title: "Schema design"
    description: "Process, normalization, foreign keys, constraints, types, primary keys."
  - id: schema-patterns
    title: "Schema patterns and changes"
    description: "Audit, soft delete, translations, denormalizing, JSON columns, online ALTER, deleting millions of rows."
  - id: time-data
    title: "Storing dates and times"
    description: "timestamptz, Jackson/JDBC time bugs and recurring appointments."
  - id: domain-cases
    title: "Domain design cases"
    description: "Counters, room and flight booking, double-entry ledgers and multi-tenancy."
  - id: replication-ha
    title: "Replicas, failover and backups"
    description: "Replication lag, read-your-writes, failover and PITR."
  - id: partition-sharding
    tier: extended
    title: "Partitioning and sharding"
    description: "Table partitioning, when to shard, shard keys and resharding."
  - id: choose-database
    tier: extended
    title: "Choosing a database"
    description: "SQL or NoSQL, ACID/BASE/CAP, B-trees, LSM and columnar."
  - id: mongodb
    tier: extended
    title: "MongoDB"
    description: "Embed or reference, schema validation, atomic updates, money types, ESR indexes, aggregation, write concern, transactions and shard keys."
  - id: elasticsearch
    tier: extended
    title: "Elasticsearch"
    description: "Inverted indexes, bool queries, syncing from the DB, reindexing."
---
