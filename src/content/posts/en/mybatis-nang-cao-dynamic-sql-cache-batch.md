---
title: "Advanced MyBatis: dynamic SQL, N+1, caching, batch inserts and paging"
description: "Dynamic SQL with where, if and foreach; N+1 from nested selects and how to load a paged list; when the first- and second-level caches return stale data; batch inserts with ExecutorType.BATCH; OFFSET or keyset."
date: 2026-12-05
area: database
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [mybatis, dynamic-sql, n-plus-1, batch-insert, pagination, cache]
---

> **MyBatis** series: [1. Mappers, #{} and resultMap](/en/posts/mybatis-co-ban-spring-boot) · **2. Dynamic SQL, N+1, caching, batching, paging**

:::summary
```mermaid
flowchart TB
  L["Page of 20 users, each with roles"] --> Q{"How to load roles?"}
  Q -->|"nested select"| N["21 SQL queries: N+1"]
  Q -->|"JOIN + LIMIT 20"| J["LIMIT cuts by role rows"]
  Q -->|"page users, then roles WHERE IN"| T["2 queries, exactly 20 users"]
```

- **Dynamic SQL**: `<where>`, `<if>`, `<foreach>` build the query from parameters. `<foreach>` over an empty list yields `IN ()`, a syntax error.
- `<collection select=...>` runs one query per parent row: 20 users become 21 queries (**N+1**).
- The **first-level cache** lives inside one `SqlSession`. The **second-level cache** is shared per namespace and easily serves stale data.
- Inserting 10,000 rows: `ExecutorType.BATCH`, flushing every 1,000 rows, instead of 10,000 calls to the DB.
- Deep `OFFSET`s get slower and slower. Big tables use **keyset** paging (`WHERE id > ?`).

**Read on if:** your list API is fast in tests but slow in production.
:::

## 1. The problem

A user list API runs in 40 ms in tests with 10 users. In production each page fires 21 SQL queries, and page 5,000 takes 3 seconds. The mapper still returns correct data, so nobody sees a bug.

## 2. Key idea

MyBatis runs exactly the SQL you wrote, and exactly as many queries as you accidentally wrote. Four places commonly make it slow or wrong: N+1, row-by-row inserts, paging, caching.

### 2.1 Which approach for each job?

| Job | Approach | Trap |
| --- | --- | --- |
| A list of parents with children | page the parents, then children `WHERE parent_id IN (...)` | JOIN + `LIMIT` counts child rows |
| One record with children | JOIN + `<collection>` (**nested result**, folding JOIN rows into objects) | without `<id>` rows fold wrongly |
| Inserting many rows | `ExecutorType.BATCH`, flush every 1,000 rows | a `<foreach>` of 50,000 rows exceeds the DB's parameter limit |
| Paging | `LIMIT ? OFFSET ?` for the first pages; keyset for big tables | `OFFSET 100000` still reads and drops 100,000 rows |

### 2.2 Should you turn on the second-level cache?

| Cache | Use when | Don't use when |
| --- | --- | --- |
| Second-level cache (`<cache/>` in XML) | rarely changing lookup tables, a single app instance | several instances, or the table is written by another service |
| Redis + `@Cacheable` | a cache shared by several instances | data changes constantly and must be fresh |

### 2.3 Where does the first-level cache surprise you?

- Inside one `@Transactional`, calling `findById(7)` twice runs **1 SQL query**. The second call hits the cache.
- Outside a transaction, every mapper call opens a new `SqlSession`, so the first-level cache is effectively absent.
- Every `insert`, `update`, `delete` in the same session clears the first-level cache.
- If something else changes the row (plain JDBC, another service), re-reading it in the transaction still returns the old value. Set `flushCache="true"` on that statement when you need a fresh read.

## 3. In Java

Batch insert: collect many `INSERT`s, then send them at once.

```java
@Service
@RequiredArgsConstructor
public class UserImporter {
    private final SqlSessionFactory factory;

    public void importAll(List<User> users) {               // e.g. 10,000 users
        try (SqlSession session = factory.openSession(ExecutorType.BATCH)) {
            UserMapper mapper = session.getMapper(UserMapper.class);
            for (int i = 0; i < users.size(); i++) {
                mapper.insert(users.get(i));                  // not sent yet, only queued
                if ((i + 1) % 1000 == 0) session.flushStatements(); // send a batch of 1,000
            }
            session.commit();                                 // 10 round trips instead of 10,000
        }
    }
}
// MySQL: add rewriteBatchedStatements=true to the JDBC URL to turn a batch into multi-VALUES INSERTs
```

A session opened by hand still takes Spring's connection (inside `@Transactional` it joins that transaction and `commit()` does nothing), but Spring never flushes or closes it, so keep the `try`. A `SqlSessionTemplate` bean with `ExecutorType.BATCH` is managed for you. Other languages: Go uses `pgx.Batch`; Node.js sends one multi-`VALUES` `INSERT`.

## 4. Working with AI

**Delegate to AI:** dynamic SQL mappers, batch insert code, tests that count SQL queries for each list API.

**Check in AI-written code:**

- [ ] No `<collection select=...>` on an API that returns a list.
- [ ] `<foreach>` is only called with a non-empty list.
- [ ] Batches are chunked and flushed; MySQL has `rewriteBatchedStatements=true`.
- [ ] No `<cache/>` when the app runs several instances or the table is written elsewhere.
- [ ] Paging has `ORDER BY` on a unique column, for example `id`.

## 5. Exercises

### Exercise 1: Pick between two proposals

API: "20 users per page, with their roles". The AI offers two options. (A) One query joining `users` with `user_roles`, `<collection>` folds the roles, `LIMIT 20`. (B) Two queries: `SELECT ... FROM users ORDER BY id LIMIT 20`, then `SELECT ... FROM user_roles WHERE user_id IN (...)`. Pick one and explain.

::::deep[Solution to Exercise 1]
Pick **B**. In (A), `LIMIT 20` counts JOIN rows. A first user with 15 roles takes 15 rows; if the second has 5, page 1 shows only 2 users. (B) is always 2 queries and exactly 20 users per page. Group the roles in Java with `Collectors.groupingBy(UserRole::getUserId)`. Test: a user with 15 roles still yields a full page of 20 users.
::::

### Exercise 2: Stale prices after an update

The app runs 3 instances. An admin changes a product price: instance 1 returns the new price, instances 2 and 3 return the old one for a whole hour. `ProductMapper.xml` has `<cache flushInterval="3600000"/>`. Diagnose it, say what to do in 15 minutes, and give the root fix.

::::deep[Solution to Exercise 2]
The second-level cache lives in each instance's memory. The `update` only clears the cache of the instance that ran it, so the other two keep the old price until `flushInterval` ends (3,600,000 ms = 1 hour). In 15 minutes: restart instances 2 and 3 one at a time. Root fix: remove `<cache/>`. If you need a cache, use Redis with a short TTL and delete the key when the price changes.
::::

## Summary

- A list with children: two queries with `IN`, no nested select.
- The first-level cache lives in one `SqlSession`; turn the second-level cache off when running several instances.
- Many inserts: `ExecutorType.BATCH` with chunks.
- Deep pages on big tables use keyset paging, not a large `OFFSET`.

Read more: [MyBatis with Spring Boot](/en/posts/mybatis-co-ban-spring-boot).

## Useful phrases for interviews

- "A nested select per parent row is how N+1 sneaks into MyBatis."
- "For a paged list with children, I load the page first and the children with one IN query."
- "We keep the second-level cache off because we run several instances."
- "The batch executor sends a thousand inserts in one round trip."
- "Keyset pagination stays fast on page 5,000 because it seeks by id instead of skipping rows."
