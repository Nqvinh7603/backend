---
title: "What does `@Transactional(readOnly = true)` actually do, and does it block writes?"
level: mid
access: pro
order: 430
subtopic: spring-transactional
tags: [transactional, read-only, hibernate, replica]
posts: [jpa-persistence-context-va-n-plus-1]
related: [transactional-self-invocation-rollback-rules, jpa-dirty-checking-flush-commit, transactional-propagation-requires-new-nested, read-your-writes-replica-routing-spring]
quiz:
  question: "A `@Transactional(readOnly = true)` method loads a `User` and calls `user.setName(\"x\")` without `save`. What happens when it returns?"
  options:
    - "Hibernate flushes on commit and the UPDATE runs as usual"
    - "Spring throws right away because the transaction is read-only"
    - "No UPDATE is sent; the change is lost without any error"
    - "Spring opens a new read-write transaction to save the change"
  answer: 2
  why: "readOnly sets flush mode MANUAL and skips snapshots, so dirty checking never runs: no write SQL reaches the DB to be rejected. The change is silently lost."
  wrong:
    - "`readOnly` sets Hibernate's flush mode to MANUAL, so there is no flush at commit and no UPDATE."
    - "Calling a setter is plain Java that nothing checks. No write statement reaches the DB to be rejected."
    - "Spring never opens an extra transaction by itself. It does only what the annotation declares."
---

## Short answer

`readOnly = true` is an optimization hint: Hibernate skips snapshots and automatic flushing, and the database runs a read-only transaction. Entity changes made inside it are lost without an error.

| Layer | What `readOnly = true` does |
|---|---|
| Hibernate | no snapshots, flush mode `MANUAL` |
| JDBC / DB | `setReadOnly(true)`: PostgreSQL and MySQL reject writes |
| Routing | no automatic replica |

**3 points to say:**

1. Main win: less memory and CPU for dirty checking.
2. Changing an entity: no error, no save.
3. No automatic replica; you route it yourself.

## 1. `setName` in a readOnly transaction produces no UPDATE

A user changes their name, the API returns 200, and after a reload the old name is still there. The log shows no error, because the method was marked `readOnly` by mistake:

```java
@Transactional(readOnly = true)
public void rename(long id, String name) {
    userRepo.findById(id).orElseThrow().setName(name);  // no error, no UPDATE
}
// a native UPDATE on PostgreSQL: ERROR: cannot execute UPDATE in a read-only transaction
```

Spring sets the flush mode to `MANUAL`, so Hibernate doesn't flush at commit. The database receives no write to reject. A native UPDATE does reach the database and fails.

## 2. Hibernate drops snapshots for read-only work

Normally each entity is loaded with a copy of its original values, and at flush Hibernate compares every field against it. Load 10,000 entities and the heap holds 10,000 extra copies. With readOnly, both the copies and the comparison go away. The entities still sit in the persistence context, so large lists still need paging.

## 3. Reading from a replica takes an `AbstractRoutingDataSource`

The routing DataSource calls `TransactionSynchronizationManager.isCurrentTransactionReadOnly()` to choose the primary or the replica. Wrap it in a `LazyConnectionDataSourceProxy` so the connection is only fetched at the first SQL statement, once the readOnly flag has been set. Without that wrapper, a readOnly transaction can still end up on the primary.

## Follow-up questions

- **A readOnly method called from a write method?** It joins the outer transaction (`REQUIRED`) and its readOnly flag is ignored.
- **Where to put it?** `@Transactional(readOnly = true)` on the service class, with `@Transactional` again on write methods; Spring Data's `SimpleJpaRepository` does the same.
- **Trap:** Use readOnly as a guard against writes and nobody notices when an entity is changed by mistake; the data just isn't saved. See [dirty checking and flush](https://steelreed.com/en/interview/jpa-hibernate/jpa-dirty-checking-flush-commit/).
