---
title: "Advanced MyBatis: dynamic SQL, N+1, caching, batch inserts and paging"
description: "A user list API takes 40 ms in tests, then runs 21 queries per page in production and 3 seconds on page 5,000. Fixing it piece by piece with MyBatis: roles in two queries, paging by id, 10,000 rows in batches, and knowing when the cache hands you old data."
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
For a list with child data, run two queries: one for the page of parents, one for the children with `IN`. For deep pages, continue from the id of the last row instead of using `OFFSET`. For many rows, insert with `ExecutorType.BATCH` inside one transaction. If the app runs several instances, leave the second-level cache off.
:::

A user list API answers in 40 ms in tests, when the database holds 10 users. In production each page of 20 users runs 21 queries, and anyone who clicks through to page 5,000 waits 3 seconds. The data is still correct, so no test is red.

## Fix N+1 from collection select with WHERE IN

**Get the page of users with one query, then the roles of exactly those users with one `WHERE IN` query.**

```mermaid
flowchart TB
  L["Page of 20 users, each with roles"] --> Q{"How to load roles?"}
  Q -->|"nested select"| N["21 SQL queries: N+1"]
  Q -->|"JOIN + LIMIT 20"| J["LIMIT cuts by role rows"]
  Q -->|"page users, then roles WHERE IN"| T["2 queries, exactly 20 users"]
```

`<collection select="...">` in the mapper file makes MyBatis run one more query per user to find their roles. This is the N+1 problem. Take the last branch:

```xml
<select id="findRolesOf" resultType="UserRole">
  SELECT user_id, role_name FROM user_roles WHERE user_id IN
  <foreach collection="userIds" item="id" open="(" separator="," close=")">#{id}</foreach>
</select>
```

- For an empty list `<foreach>` writes nothing and the statement has a syntax error. Check in Java and return early.
- Search screen: use an `<if>` for each box that is filled in, wrapped in `<where>`, which drops the extra `AND` at the front.
- Detail page of one user: a single JOIN is enough. Declare `<id>` in the `resultMap` so MyBatis knows which rows are the same person.

## Replace a large OFFSET with keyset pagination

**Continue from the id of the last row on the previous page, and every page is as fast as the first, given an index on `id`.**

| | `OFFSET` | Keyset |
| --- | --- | --- |
| SQL | `LIMIT 20 OFFSET 99980` | `WHERE id > #{lastId} ORDER BY id LIMIT 20` |
| Page 5,000 | Reads and throws away 99,980 rows | Goes straight to the 20 rows |
| Jump to any page | Yes | No, only "next" |
| Suits | Admin screens that stay within the first few pages | Lists that go deep |

Either way, `ORDER BY` a column with no duplicates, or the same user can show up on two pages.

## Insert 10,000 rows in batches with ExecutorType.BATCH

**Use `ExecutorType.BATCH` to send batches of 1,000, inside `@Transactional` so an error in any batch undoes everything.**

Calling `insert` 10,000 times means 10,000 round trips. One big `INSERT` runs into a limit: PostgreSQL accepts at most 65,535 parameters per statement, and 50,000 users with two columns is already 100,000.

```java
@Service
@RequiredArgsConstructor
public class UserImporter {
    private final SqlSessionFactory factory;

    @Transactional                                            // without this, each batch is saved as soon as it is sent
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

This session borrows Spring's connection, which outside a transaction commits whatever has been sent. I tried importing 3,000 users with one bad row in the third batch: without `@Transactional` the first two batches stayed in the table, with it the table was clean.

Keep the `try` block too, because Spring won't close this session for you.

## Use the MyBatis first-level and second-level caches correctly

**The first-level cache lives in one transaction and usually helps. The second-level cache is separate per instance, so leave it off when you run several.**

| Cache | Where it goes wrong | What to do |
| --- | --- | --- |
| First-level, always there | Another service has just changed the row, and you still read the old value | Set `flushCache="true"` on a query that must go back to the database |
| Second-level, turned on with `<cache/>` | Each instance keeps its own copy | Only for lookup tables that rarely change, on one machine. From two instances up, use Redis with `@Cacheable` |

Two `findById(7)` calls in one transaction return the same object. If you `setStatus` without saving, the next read shows the new status although the database hasn't changed.

## Exercises

### Exercise 1: Choose JOIN with LIMIT or two queries with IN

The API returns 20 users per page, with their roles. An AI offers two options. (A) One query joining `users` with `user_roles`, `<collection>` folds the roles, `LIMIT 20`. (B) Two queries: `SELECT ... FROM users ORDER BY id LIMIT 20`, then `SELECT ... FROM user_roles WHERE user_id IN (...)`. Which one do you pick, and where does (A) go wrong?

::::deep[Solution to Exercise 1]
Pick B. In A, `LIMIT 20` counts rows after the join. A first user with 15 roles uses 15 of them, a second user with 5 roles fills the rest, and page 1 shows just 2 people.

B always runs exactly 2 queries and always returns 20 users. Group the roles in Java with `Collectors.groupingBy(UserRole::getUserId)`. Write a test with a user who has 15 roles: the first page must still hold 20 people.
::::

### Exercise 2: Second-level cache returns old prices on 3 instances

The app runs 3 instances. An admin changes a product price: instance 1 returns the new price, instances 2 and 3 return the old one for a whole hour. `ProductMapper.xml` contains `<cache flushInterval="3600000"/>`. Why, what do you do in the first 15 minutes, and what is the real fix?

::::deep[Solution to Exercise 2]
Each instance has its own second-level cache. The `update` only clears the cache on the instance that ran it, and the other two keep the old price until `flushInterval` runs out: 3,600,000 ms is exactly one hour.

In the first 15 minutes, restart instances 2 and 3 one after the other. The real fix is to remove the `<cache/>` tag. If the product page still needs a cache, use Redis with a short TTL and delete the key whenever the price changes.
::::

## Useful phrases for interviews

- "A nested select per parent row is how N+1 sneaks into MyBatis."
- "For a paged list with children, I load the page first and the children with one IN query."
- "We keep the second-level cache off because we run several instances."
- "The batch executor sends a thousand inserts in one round trip."
- "Keyset pagination stays fast on page 5,000 because it seeks by id instead of skipping rows."
