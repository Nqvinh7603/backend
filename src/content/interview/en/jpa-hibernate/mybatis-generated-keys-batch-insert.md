---
title: "How does a MyBatis insert get the generated id? For 10,000 rows, ExecutorType.BATCH or foreach?"
level: mid
access: pro
order: 650
subtopic: mybatis
tags: [mybatis, insert, batch-insert, generated-keys]
posts: [mybatis-nang-cao-dynamic-sql-cache-batch]
related: [jpa-batch-insert-identity-generation, mybatis-dynamic-sql-xml-vs-annotation]
quiz:
  question: "A mapper has `@Options(useGeneratedKeys = true, keyProperty = \"id\")` on `int insert(User u)`. After the call, where is the new id?"
  options:
    - "In the return value of the `insert` method"
    - "In the `id` field of the very `u` object you passed in"
    - "Only after an extra `SELECT LAST_INSERT_ID()` call"
    - "In a `KeyHolder` bean that Spring injects"
  answer: 1
  why: "MyBatis reads the key the DB generated and sets it on the field named by `keyProperty`. The return value is still the number of affected rows, usually 1."
  wrong:
    - "The return value of `insert` is the number of affected rows, usually 1, not the id."
    - "`useGeneratedKeys` already fetches the key through JDBC as part of the insert, so no extra SELECT is needed."
    - "`KeyHolder` is the `JdbcTemplate` way, and even there you create and pass it yourself. MyBatis does not use it."
---

## Short answer

Turn on `useGeneratedKeys` and `keyProperty`, and MyBatis sets the new id on the object you inserted. For many rows use `ExecutorType.BATCH` in chunks, or `<foreach>` with small chunks.

| Approach | 10,000 rows | Limit |
| --- | --- | --- |
| Call `insert` per row | 10,000 trips to the DB | slow |
| One `<foreach>` statement | 1 huge statement | exceeds parameter limits |
| `ExecutorType.BATCH`, chunks of 1,000 | 10 trips | needs flushing, ids are harder |

**3 points to say:**

1. The new id lands in a field of the inserted object.
2. BATCH queues statements and sends them in chunks.
3. Always chunk at 500 to 1,000 rows.

## 1. Get the new id with `useGeneratedKeys`

After saving a user, the next step is often a profile row that points to that user's id. The DB generates the id, so MyBatis has to bring it back:

```java
@Insert("INSERT INTO users(name) VALUES (#{name})")
@Options(useGeneratedKeys = true, keyProperty = "id")
int insert(User u);   // returns 1; u.getId() = 42
```

The returned 1 is the number of rows written. Read the 42 from `u.getId()`; no extra `SELECT` is needed. On Oracle with a sequence, use `<selectKey>` to read the sequence before the insert.

## 2. A large `<foreach>` exceeds the parameter limit

PostgreSQL accepts at most 65,535 parameters per statement. With 3 columns, 50,000 rows need 150,000, so the statement is rejected. On MySQL you hit the packet size instead (`max_allowed_packet`).

Chunks of 1,000 rows bring that down to 3,000 parameters per statement. That is enough for a few thousand rows; beyond that prefer BATCH, where the SQL stays short.

## 3. `ExecutorType.BATCH` sends SQL only on flush

Calling `insert` in BATCH mode only puts the statement in a queue. It leaves on `flushStatements()` or commit, so a duplicate key error also appears there, far from the line that caused it.

On MySQL, add `rewriteBatchedStatements=true` to the URL, or the driver still sends one statement at a time. In Spring, declare a `SqlSessionTemplate` of type BATCH. If you call `openSession(BATCH)` yourself and forget to flush, whatever is still queued is lost.

## Follow-up questions

- **Ids from a `<foreach>` insert?** MySQL and PostgreSQL can return many ids; check with your driver.
- **A chunk fails halfway?** Roll back the whole transaction and rerun.
- **Trap:** `long id = mapper.insert(u)` compiles just fine, and every profile you save afterwards points to user number 1.
