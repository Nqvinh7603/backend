---
title: "Write MyBatis SQL with annotations or XML? How do dynamic SQL tags <if>, <foreach>, <choose>, <sql> work, and how does #{} differ from ${}?"
level: junior
access: pro
order: 620
subtopic: mybatis
tags: [mybatis, dynamic-sql, sql-injection]
posts: [mybatis-co-ban-spring-boot, mybatis-nang-cao-dynamic-sql-cache-batch]
related: [jpa-vs-hibernate-vs-jdbc-mybatis, mybatis-resulttype-vs-resultmap, sql-injection-prevention-java]
quiz:
  question: "A MyBatis mapper has `ORDER BY ${sortColumn}`, with `sortColumn` taken straight from the query string. What is the problem?"
  options:
    - "None: MyBatis escapes `${}` just like `#{}`"
    - "An error, because `${}` cannot be used in `ORDER BY`"
    - "It is only slower, since the prepared statement cache is not used"
    - "SQL injection: `${}` inserts the raw string; whitelist column names"
  answer: 3
  why: "`${}` pastes the raw string into the SQL and MyBatis does not escape it. A column name cannot be bound with `#{}`, so check it against a whitelist before inserting it."
  wrong:
    - "Only `#{}` binds a parameter safely through a prepared statement. `${}` pastes the raw string into the SQL with no escaping."
    - "`${}` does work in `ORDER BY`, and that is its most common use, since column names cannot be bound with `#{}`."
    - "Speed is the minor point; the real problem is that a user-supplied string runs as part of the SQL statement."
---

## Short answer

**Annotations** (`@Select`) fit short, fixed statements; **dynamic SQL** (optional conditions) belongs in **XML** with `<where>`, `<if>`, `<foreach>`. Most important: **`#{}` passes parameters safely**, **`${}` pastes the string straight in** and invites SQL injection.

```mermaid
flowchart TD
  Q{"What kind of SQL?"} -->|"short, fixed"| A["annotation @Select"]
  Q -->|"optional conditions"| X["XML: where, if, foreach"]
  X --> V{"What goes into SQL?"}
  V -->|"a value"| S["bind a parameter: safe"]
  V -->|"a column name"| U["paste a string: whitelist only"]
```

**3 points to say:**

1. Every value uses `#{}`.
2. `${}` only for column names checked against a whitelist.
3. `<choose>` picks exactly one branch; several `<if>`s pick every true one.

## 1. How do you write a search with optional conditions?

Like a search form: only the boxes the user filled in add a condition.

```xml
<where>   <!-- drops the leading AND -->
  <if test="name != null">AND name LIKE CONCAT('%', #{name}, '%')</if>
  <if test="status != null">AND status = #{status}</if>
</where>
```

`<foreach>` builds `IN (...)`; an empty list outputs nothing after `IN`, a syntax error, so check it first.

## 2. How does `#{}` differ from `${}`?

| | `#{name}` | `${name}` |
|---|---|---|
| How it works | a `PreparedStatement` `?` | pastes the raw string |
| SQL injection | safe | possible |
| Use for | every value | column and table names |

## 3. How do you write a safe dynamic sort?

Never paste the column name from the request; map it through a whitelist:

```xml
ORDER BY <choose>
  <when test="sort == 'name'">name</when>
  <otherwise>id</otherwise>
</choose>
```

## Follow-up questions

- **Update only the non-null fields?** Use `<set>` + `<if>`; it drops the trailing comma.
- **Insert tens of thousands of rows?** Use `ExecutorType.BATCH` with chunks of a few hundred to a few thousand rows.
- **Trap:** "MyBatis prevents SQL injection by itself." Only with `#{}`; `${}` is string concatenation.
