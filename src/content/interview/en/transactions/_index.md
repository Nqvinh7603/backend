---
title: "Transactions & Locking"
description: "ACID, isolation levels, MVCC, InnoDB locks, deadlocks, optimistic and pessimistic locking, and @Transactional."
order: 120
concise: true
subtopics:
  - id: acid-isolation
    title: "ACID and isolation"
    description: "ACID, JDBC transactions, isolation levels, MVCC, lost updates and write skew."
  - id: database-locks
    title: "Database locks"
    description: "Shared/exclusive locks, gap locks, deadlocks and SKIP LOCKED."
  - id: concurrency-control
    title: "Handling concurrent writes"
    description: "Check-then-act, optimistic vs pessimistic locks, versions and no double-selling."
  - id: spring-transactional
    title: "@Transactional and long transactions"
    description: "Self-invocation and its fixes, propagation, long transactions that stall the DB."
---
