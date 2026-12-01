---
title: "When does N+1 happen in MyBatis? How do you handle nested select, nested results and pagination?"
level: mid
access: pro
order: 630
subtopic: mybatis
tags: [mybatis, n-plus-one, performance, pagination]
posts: [orm-va-jpa, jpa-persistence-context-va-n-plus-1]
related: [mybatis-resulttype-vs-resultmap, jpa-n-plus-one-problem]
quiz:
  question: "A paginated user list shows each user's roles. What is the best way to load this in MyBatis?"
  options:
    - "Two queries: a user page with `LIMIT`, then roles by `IN` on the user ids"
    - "`<collection select=...>`, running a nested select per user"
    - "One JOIN with a nested result and `LIMIT` on the JOIN"
    - "Switch to `resultType` so MyBatis groups roles into users itself"
  answer: 0
  why: "A nested select is N+1, and `LIMIT` on a JOIN cuts by child rows, not by user. Two queries with `IN` page correctly and cost only two queries."
---

## Short answer

MyBatis gets N+1 when a `<collection>`/`<association>` uses a **nested select** (`select="..."`): after loading N users it runs **one more query per user**. Fix it with a **nested result** (one JOIN query) or **two queries with `IN`**; for paginated lists use the two-query approach.

```mermaid
flowchart TD
  Q{"What are you loading?"} -->|"one record"| NS["nested select: fine"]
  Q -->|"list, no paging"| NR["nested result<br/>one JOIN query"]
  Q -->|"paginated list"| TW["query 1: parents LIMIT<br/>query 2: children WHERE IN"]
  TW --> G["stitch in Java"]
```

**3 points to say:**

1. N+1 comes from **`select=` nested in a `resultMap`** when loading a list; it's about how the mapping is written, **not about having an ORM**.
2. **JOIN + nested result**: one query, but parent data repeats and you **can't `LIMIT` by parent**.
3. Paginated lists: **two queries**, children fetched with `IN`; nested select is only fine for **a single record** or rarely read relations.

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

## Follow-up questions

- **How do you stop N+1 from coming back?** Integration tests that count SQL statements (datasource-proxy) for list APIs.
- **JOIN several collections at once?** A Cartesian product: 10 orders × 5 addresses = 50 rows per user; split the queries.
- **The `IN` list is too long?** Batch it, or on PostgreSQL use `= ANY(#{ids}::bigint[])` with one array parameter (needs an `ArrayTypeHandler`).
- **Trap:** "MyBatis isn't an ORM, so it has no N+1." N+1 comes from how the mapping is written, not from the ORM.
