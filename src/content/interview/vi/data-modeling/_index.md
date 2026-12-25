---
title: "Thiết kế dữ liệu & mở rộng"
description: "Normalize, key và constraint, thiết kế schema cho bài toán thật, replication, partition, sharding, Elasticsearch và chọn NoSQL."
order: 105
concise: true
subtopics:
  - id: schema-basics
    title: "Thiết kế schema"
    description: "Quy trình, normalize, foreign key, constraint, kiểu dữ liệu, primary key."
  - id: schema-patterns
    title: "Mẫu schema và đổi schema"
    description: "Audit, soft delete, đa ngôn ngữ, denormalize, cột JSON, ALTER online và xoá hàng triệu dòng."
  - id: time-data
    title: "Lưu ngày giờ"
    description: "timestamptz, Jackson/JDBC lệch giờ và lịch hẹn lặp lại."
  - id: domain-cases
    title: "Bài thiết kế theo nghiệp vụ"
    description: "Counter, đặt phòng, đặt vé máy bay, sổ cái ghi kép và multi-tenant."
  - id: replication-ha
    title: "Replica, failover và backup"
    description: "Replication lag, read-your-writes, failover và PITR."
  - id: partition-sharding
    tier: extended
    title: "Partition và sharding"
    description: "Partition bảng, khi nào shard, chọn shard key và resharding."
  - id: choose-database
    tier: extended
    title: "Chọn loại database"
    description: "SQL hay NoSQL, ACID/BASE/CAP, B-tree, LSM và columnar."
  - id: mongodb
    tier: extended
    title: "MongoDB"
    description: "Embed hay reference, schema validation, update atomic, kiểu tiền, index ESR, aggregation, write concern, transaction và shard key."
  - id: elasticsearch
    tier: extended
    title: "Elasticsearch"
    description: "Inverted index, truy vấn bool, đồng bộ từ DB và reindex."
---
