---
title: "Transactions & Locking"
description: "ACID, isolation level, MVCC, lock của InnoDB, deadlock, optimistic và pessimistic locking, @Transactional."
order: 120
subtopics:
  - id: acid-isolation
    title: "ACID và isolation"
    description: "ACID, isolation level, MVCC, lost update và write skew."
  - id: database-locks
    title: "Khoá trong database"
    description: "Shared/exclusive, gap lock, deadlock và SKIP LOCKED."
  - id: concurrency-control
    title: "Chống tranh chấp dữ liệu"
    description: "Optimistic/pessimistic lock, check-then-act, bán vé và sổ cái."
  - id: spring-transactional
    title: "@Transactional và transaction dài"
    description: "Self-invocation, propagation và transaction dài làm chậm cả DB."
---
