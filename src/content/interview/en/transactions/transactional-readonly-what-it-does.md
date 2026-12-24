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

`readOnly = true` is an **optimization hint**: Hibernate **skips snapshots and flushing**, and the DB runs a **READ ONLY** transaction. Entity changes inside it are **silently lost**.

| Layer | What `readOnly = true` does |
|---|---|
| Hibernate | no snapshots, flush mode `MANUAL` |
| JDBC / DB | `setReadOnly(true)`: PostgreSQL and MySQL reject writes |
| Routing | no automatic replica |

**3 points to say:**

1. Main win: less memory and CPU for dirty checking.
2. Changing an entity: no error, no save.
3. No automatic replica; you route it yourself.

## 1. What does it save?

Like reading a library book in the reading room: the librarian doesn't record its condition, because you aren't taking it home.

- **Snapshots**: normally Hibernate keeps a copy of each entity to compare at flush; readOnly drops them.
- **Flush**: no flush, so no field-by-field comparison at commit.
- With a list of 10,000 entities the difference shows up in heap and CPU.

## 2. What if you write inside a readOnly transaction?

```java
@Transactional(readOnly = true)
public void rename(long id, String name) {
    userRepo.findById(id).orElseThrow().setName(name);  // no error, no UPDATE
}
// a native UPDATE on PostgreSQL: ERROR: cannot execute UPDATE in a read-only transaction
```

## 3. Does it read from a replica automatically?

No. You need an `AbstractRoutingDataSource` that checks `TransactionSynchronizationManager.isCurrentTransactionReadOnly()`, wrapped in a `LazyConnectionDataSourceProxy` so the connection is fetched after the readOnly flag is set.

## Follow-up questions

- **A readOnly method called from a write method?** It joins the outer transaction (`REQUIRED`) and its readOnly flag is ignored.
- **Where to put it?** `@Transactional(readOnly = true)` on the service class, write methods override with `@Transactional`; Spring Data's `SimpleJpaRepository` does exactly that.
- **Trap:** "readOnly blocks every write." Entity changes are just silently lost; see [dirty checking and flush](https://steelreed.com/en/interview/jpa-hibernate/jpa-dirty-checking-flush-commit/).
