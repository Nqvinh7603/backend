---
title: "When does N+1 happen in MyBatis? How do you handle nested select, nested results and pagination?"
level: mid
access: pro
order: 640
subtopic: mybatis
tags: [mybatis, n-plus-one, performance, pagination]
posts: [mybatis-nang-cao-dynamic-sql-cache-batch, jpa-persistence-context-va-n-plus-1]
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
  wrong:
    - "A nested select runs one more role query per user: a page of 20 users becomes 21 queries, a textbook N+1."
    - "`LIMIT` on the JOIN counts user-role rows, so users with many roles take several rows and the page comes up short."
    - "`resultType` only maps each row to one flat object; grouping child rows into a list needs a `resultMap` with `<collection>`."
---

## Short answer

MyBatis gets N+1 when a `<collection>` uses a **nested select** (`select="..."`): fetch N users, then run **one extra query per user**. For paged lists, fix it with **two queries**: the page of parents, then the children with `IN`.

```mermaid
flowchart TD
  Q{"What are you loading?"} -->|"one record"| NS["nested select: fine"]
  Q -->|"list, no paging"| NR["one JOIN query"]
  Q -->|"paged list"| TW["query 1: parents LIMIT<br/>query 2: children WHERE IN"]
```

**3 points to say:**

1. N+1 comes from how you write the mapping, not from an ORM.
2. A collection JOIN cannot page correctly.
3. For paging, use two queries with `IN`.

## 1. What does N+1 look like?

Like phoning every customer to ask about their orders instead of printing one list.

```xml
<collection property="orders" column="id" select="findOrdersByUserId"/>  <!-- 1 query per user -->
```

100 users become 101 SQL statements; mapper logs at `DEBUG` show the same statement repeating.

## 2. Why does a JOIN break paging?

`LIMIT 20` counts **joined rows**, not users: if the first user has 15 orders, page 1 holds only 2 users. Do it in two steps:

```sql
SELECT id, name FROM users ORDER BY id LIMIT 20;
SELECT * FROM orders WHERE user_id IN (/* the 20 ids above */);
```

Then group by `userId` in Java: always exactly 2 queries.

## 3. When is a nested select still fine?

- A detail page for one record: 1 + 1 queries.
- A rarely-read relation with lazy loading on: it runs only when the getter is called.

## Follow-up questions

- **How do you stop N+1 coming back?** Integration tests that count SQL statements for list APIs.
- **The `IN` list is too long?** Split it into chunks, or use PostgreSQL `= ANY(...)` with one array parameter.
- **Trap:** "MyBatis has no ORM, so no N+1." N+1 comes from how the mapping is written.
