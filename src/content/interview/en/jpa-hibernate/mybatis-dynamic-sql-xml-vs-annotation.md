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

Use annotations for short, fixed statements and XML for SQL with optional conditions. `#{}` passes a value safely; `${}` pastes the string straight into the SQL, which opens the door to SQL injection.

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

## 1. Write optional conditions with `<where>` and `<if>`

If the user only types a name, the SQL must not mention `status`. In `@Select` that means putting a `<script>` tag inside a Java string, which is painful to read, so this belongs in XML:

```xml
<where>   <!-- drops the leading AND -->
  <if test="name != null">AND name LIKE CONCAT('%', #{name}, '%')</if>
  <if test="status != null">AND status = #{status}</if>
</where>
```

Leave both boxes empty and `<where>` outputs nothing. A fragment used by several statements goes in `<sql>` and is pulled in with `<include>`.

`<foreach>` builds the list for `IN (...)`. An empty list also outputs nothing, so the SQL stops at `IN` and the DB reports a syntax error. Check for an empty list before calling the mapper.

## 2. `#{}` binds a parameter, `${}` pastes the string

With `#{name}`, MyBatis puts a `?` in the SQL and sends the value separately through a `PreparedStatement`. Someone who types `' OR '1'='1` just makes the DB look for a person with that name.

With `${name}`, that string becomes part of the statement and gets executed. You still need `${}` now and then, because a `?` cannot stand in for a column or table name.

## 3. Whitelist `ORDER BY` columns with `<choose>`

Don't take the column name from the request and paste it in. Let the request send a keyword and keep the real names in the XML:

```xml
ORDER BY <choose>
  <when test="sort == 'name'">name</when>
  <otherwise>id</otherwise>
</choose>
```

Anything unexpected falls into `<otherwise>` and never touches the SQL.

## Follow-up questions

- **Update only the non-null fields?** Use `<set>` + `<if>`; it drops the trailing comma.
- **Insert tens of thousands of rows?** Use `ExecutorType.BATCH` with chunks of a few hundred to a few thousand rows.
- **Trap:** Assuming MyBatis takes care of SQL injection for you. A single `ORDER BY ${sort}` fed from the query string is enough to leak data.
