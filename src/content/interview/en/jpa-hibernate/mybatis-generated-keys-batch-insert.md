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

Turn on **`useGeneratedKeys`** + **`keyProperty`**: MyBatis sets the new id on the object you inserted. For many rows use **`ExecutorType.BATCH`** in chunks, or a multi-VALUES `<foreach>` with small chunks.

| Approach | 10,000 rows | Limit |
| --- | --- | --- |
| Call `insert` per row | 10,000 trips to the DB | slow |
| One `<foreach>` statement | 1 huge statement | exceeds parameter limits |
| `ExecutorType.BATCH`, chunks of 1,000 | 10 trips | needs flushing, ids are harder |

**3 points to say:**

1. The new id lands in the object's field, not the return value.
2. BATCH queues statements and sends them in chunks.
3. Always chunk at 500–1,000 rows.

## 1. How do you get the generated id?

Like taking a ticket at the bank: the machine prints the number and you hold it right away.

```java
@Insert("INSERT INTO users(name) VALUES (#{name})")
@Options(useGeneratedKeys = true, keyProperty = "id")
int insert(User u);   // returns 1; u.getId() = 42
```

On Oracle with a sequence, use `<selectKey>` to read the sequence before the insert.

## 2. Why does a `<foreach>` of 50,000 rows fail?

- PostgreSQL accepts at most 65,535 parameters per statement: 50,000 rows × 3 columns is 150,000.
- MySQL limits the packet size (`max_allowed_packet`).
- The longer the statement, the longer the DB takes to parse it.

Chunks of 500–1,000 rows are safe for both approaches.

## 3. What are the BATCH traps?

- Nothing is sent until `flushStatements()` or commit, so errors surface late.
- MySQL needs `rewriteBatchedStatements=true`, or it still sends one statement at a time.
- A session opened by hand with `openSession(BATCH)` is not synchronized by Spring: you must `flushStatements()` and close it yourself, or queued statements are lost; use a `SqlSessionTemplate` with BATCH.

## Follow-up questions

- **Ids from a `<foreach>` insert?** MySQL and PostgreSQL can return many ids; check with your driver.
- **A chunk fails halfway?** Roll back the whole transaction and rerun, or write failed chunks to a separate table.
- **Trap:** "The return value of `insert` is the new id." It is the number of affected rows.
