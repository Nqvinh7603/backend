---
title: "What is a bind variable? Why does concatenated SQL slow Oracle down under load?"
level: mid
access: pro
order: 760
subtopic: oracle
tags: [oracle, performance, prepared-statement, sql-injection]
posts: [sql-chay-the-nao-va-execution-plan, connection-pool-hikaricp]
related: [query-fast-in-psql-slow-in-java, planner-row-estimate-statistics, slow-query-investigation-sql]
quiz:
  question: "An order page puts the order id straight into the SQL: `WHERE id = 1001`, `WHERE id = 1002`… What costs Oracle the most CPU under load?"
  options:
    - "Reading the whole table, because a literal in the query cannot use an index"
    - "Sending results back to the app"
    - "Parsing each query again, because every one is a new query"
    - "Locking rows, because each `SELECT` holds a lock"
  answer: 2
  why: "One different number makes a different SQL text. Oracle has to analyse it and pick a plan from scratch each time (a hard parse), and keeps every one of them in the shared pool."
  wrong:
    - "`id = 1001` uses the index as usual. The slow part is analysing the query, not reading."
    - "Each call returns one order. That part is small and the same either way."
    - "In Oracle a plain `SELECT` locks no rows."
---

## Short answer

A **bind variable** is a placeholder in the SQL, with the value sent separately: `WHERE id = ?`. The text never changes, so Oracle **reuses the plan** (soft parse). With concatenation every value is a new query, analysed from scratch (**hard parse**).

| | Concatenated | Bind variable |
|---|---|---|
| 10,000 order ids | 10,000 queries | 1 query |
| Each run | Hard parse | Soft parse |
| SQL injection | Open to it | No |

**3 points to say:**

1. One different character is a different query.
2. Hard parsing costs CPU.
3. In Java: `PreparedStatement` with `?`.

## 1. What makes a hard parse expensive?

Oracle checks syntax and privileges, then picks a plan. Thousands of times a second, that fills the CPU and sessions fight over the **shared pool** (the memory that holds queries and plans).

```java
// Every id is a new SQL text
jdbc.queryForObject("SELECT total FROM orders WHERE id = " + id, BigDecimal.class);

// One text for every id
jdbc.queryForObject("SELECT total FROM orders WHERE id = ?", BigDecimal.class, id);
```

JPA and Spring Data already use bind variables.

## 2. What about `IN` lists of different lengths?

`IN (?, ?)` and `IN (?, ?, ?)` are two queries. Turn on `hibernate.query.in_clause_parameter_padding`: Hibernate pads to 2, 4, 8, 16… parameters, which leaves a few queries.

## 3. When does a bind variable make things slower?

When data is uneven: 95% of orders are `DONE`, 1% are `PENDING`. Oracle picks the plan from the first value it sees (bind peeking), so a plan that suits `DONE` can be poor for `PENDING`.

When row counts differ a lot, Oracle keeps extra plans. For a column with few values, writing `status = 'PENDING'` directly is fine too.

## Follow-up questions

- **How do you find concatenated queries?** Group `v$sql` by `force_matching_signature`: one signature means the same query with different values.
- **What about `CURSOR_SHARING = FORCE`?** First aid: Oracle turns the values into binds, but SQL injection is still there.
- **`IN` with more than 1,000 items?** Before 23ai it fails with ORA-01795. Use batches, or a temporary table and a join.
- **Trap:** "We use `PreparedStatement`, so we are safe." If the string is concatenated before `prepareStatement`, nothing is bound.
