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

N+1 happens when a `<collection>` uses a nested select: fetch N users, then run one more query for each. For a paged list use two queries, the page of parents first, then the children with `IN`.

```mermaid
flowchart TD
  Q{"What are you loading?"} -->|"one record"| NS["nested select: fine"]
  Q -->|"list, no paging"| NR["one JOIN query"]
  Q -->|"paged list"| TW["query 1: parents LIMIT<br/>query 2: children WHERE IN"]
```

**3 points to say:**

1. N+1 comes from how you write the mapping.
2. A collection JOIN cannot page correctly.
3. For paging, use two queries with `IN`.

## 1. 101 SQL statements in the log for 100 users

Set the mapper log to `DEBUG` and open the list screen. The first statement fetches 100 users, followed by 100 identical order queries that differ only in `user_id`. The culprit is the `select` attribute on this line:

```xml
<collection property="orders" column="id" select="findOrdersByUserId"/>  <!-- 1 query per user -->
```

Each time MyBatis builds a user, it calls `findOrdersByUserId` for that user. A dev machine with 5 users never feels slow, so nobody notices.

## 2. One JOIN instead, and the page comes up short

For a list without paging, a single JOIN is the simplest fix. Add `LIMIT 20` and it breaks, because the DB counts rows after the JOIN. If the first user has 15 orders and the second has 5, that is already 20 rows and page 1 holds only 2 users.

So cut the page on the users table first, then fetch the orders:

```sql
SELECT id, name FROM users ORDER BY id LIMIT 20;
SELECT * FROM orders WHERE user_id IN (/* the 20 ids above */);
```

Then group the orders by `userId` in Java. You write a few extra lines for the grouping, and in return each page has its full 20 users for just 2 queries.

## 3. Where a nested select is fine

A detail page for one user costs 1 + 1 queries, so leave it as it is; it reads well. For a relation that is rarely needed, turn on lazy loading and the child query runs only when someone calls the getter. If a loop calls that getter on every user, though, N+1 is back.

## Follow-up questions

- **How do you stop N+1 coming back?** Integration tests that count SQL statements for list APIs.
- **The `IN` list is too long?** Split it into chunks, or use PostgreSQL `= ANY(...)` with one array parameter.
- **Trap:** Treating N+1 as a Hibernate-only problem and never checking the mappers. One `<collection select=...>` behind a list API is all it takes.
