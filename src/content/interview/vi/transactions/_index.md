---
title: "Transactions & Locking"
description: "ACID, isolation level, MVCC, lock của InnoDB, deadlock, optimistic và pessimistic locking, @Transactional."
order: 120
concise: true
subtopics:
  - id: acid-isolation
    title: "ACID và isolation"
    description: "ACID, transaction với JDBC, isolation level, MVCC, lost update và write skew."
  - id: database-locks
    title: "Khoá trong database"
    description: "Shared/exclusive, gap lock, deadlock và SKIP LOCKED."
  - id: concurrency-control
    title: "Chống race condition dữ liệu"
    description: "Check-then-act, optimistic/pessimistic lock, version và chống bán trùng ghế."
  - id: spring-transactional
    title: "@Transactional và transaction dài"
    description: "Self-invocation và cách sửa, propagation, transaction dài làm chậm cả DB."
---
