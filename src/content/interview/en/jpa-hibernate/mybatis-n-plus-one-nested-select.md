---
title: "When does N+1 happen in MyBatis? How do you handle nested select, nested results and pagination?"
level: mid
access: pro
order: 230
tags: [mybatis, n-plus-one, performance, pagination]
posts: [orm-va-jpa, jpa-persistence-context-va-n-plus-1]
related: [mybatis-resulttype-vs-resultmap, jpa-n-plus-one-problem, mybatis-first-second-level-cache]
---

## Short answer

MyBatis hits N+1 when a `<collection>` or `<association>` uses a **nested select** (the `select="..."` attribute): after fetching N users, MyBatis runs **one more query per user**. Fix it with a **nested result** (one JOIN, a `resultMap` that merges rows), or **two queries with `IN`** merged in Java. But a JOIN on a collection **breaks pagination**, so paginated lists usually use the two-query approach.

## 1. What does N+1 look like?

```xml
<resultMap id="UserMap" type="User">
  <id property="id" column="id"/>
  <collection property="orders" column="id" select="findOrdersByUserId"/>  <!-- 1 query / user -->
</resultMap>
<select id="findAll" resultMap="UserMap">SELECT * FROM users</select>
```

100 users become 101 SQL statements. Mapper logging at `DEBUG` (`logging.level.com.acme.mapper=DEBUG`) shows the same statement repeating with different `user_id`s.

## 2. How do the three fixes differ?

| Approach | Queries | Pros | Cons |
|---|---|---|---|
| Nested result (JOIN + `<collection>`) | 1 | Compact | Parent data repeats per child; can't `LIMIT` by parent |
| Two queries: parents, then children `WHERE user_id IN (...)` | 2 | Correct paging, no repeated data | Merge in Java |
| Nested select + lazy loading | 1 + one per access | Loads only when needed | Still N+1 if you walk the whole list |

## 3. Why does a collection JOIN break pagination?

`LIMIT 20` applies to **JOIN rows**: if the first user has 15 orders, page 1 holds only 2 users, and the second user may have **some of its orders cut off**. Do it in two steps:

```sql
SELECT id, name FROM users WHERE status = 'ACTIVE' ORDER BY id LIMIT 20;   -- the parent page
SELECT * FROM orders WHERE user_id IN (/* the 20 ids above */);            -- children for the whole page
```

Then `groupingBy(Order::getUserId)` in Java: always **2 queries**, however many users the page holds.

## 4. When is a nested select still fine?

- **A single-record detail page**: 1 + 1 queries, acceptable.
- **Rarely read relationships**, with lazy loading (`fetchType="lazy"`): runs only when the getter is called. Lazy loading needs a proxy, and the session must still be open when accessed.

## Summary

- N+1 in MyBatis comes from a nested `select=` in a `resultMap` when loading lists.
- JOIN + nested result: one query, but no paging by parent.
- Paginated lists: two queries, children fetched with `IN`.
- Nested selects are only fine for one record or rarely read relationships.

## Follow-up questions

- **How do you stop N+1 from coming back?** Integration tests that count SQL statements (datasource-proxy) for list APIs.
- **JOIN several collections at once?** A Cartesian product: 10 orders × 5 addresses = 50 rows per user; split the queries.
- **The `IN` list is too long?** Batch it, or on PostgreSQL use `= ANY(#{ids}::bigint[])` with one array parameter (needs an `ArrayTypeHandler`).
- **Trap:** "MyBatis isn't an ORM, so it has no N+1." N+1 comes from how the mapping is written, not from the ORM.
