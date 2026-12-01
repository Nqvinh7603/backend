---
title: "Write MyBatis SQL with annotations or XML? How do dynamic SQL tags <if>, <foreach>, <choose>, <sql> work, and how does #{} differ from ${}?"
level: junior
access: free
order: 610
subtopic: mybatis
tags: [mybatis, dynamic-sql, sql-injection]
posts: [orm-va-jpa]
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
---

## Short answer

**Annotations** (`@Select`) fit short, fixed statements; for **dynamic SQL** or nested `resultMap`s use **XML** with `<where>`, `<if>`, `<foreach>`, `<choose>`, `<sql>`. Most important: **`#{}` binds parameters safely**, **`${}` pastes the string straight in** and invites SQL injection.

```mermaid
flowchart TD
  Q{"What is the SQL like?"} -->|"short, fixed"| A["annotation @Select"]
  Q -->|"optional filters, IN"| X["XML dynamic SQL"]
  X --> V{"What goes into SQL?"}
  V -->|"a value"| S["bound parameter<br/>safe"]
  V -->|"column, table name"| U["string insert<br/>whitelist only"]
```

**3 points to say:**

1. **`<where>` + `<if>`** for optional conditions, **`<foreach>`** for `IN` and multi-row inserts, `<sql>` + `<include>` for reuse.
2. **`<choose>`** picks **exactly one branch**, the first that matches; with several `<if>`s every true branch is included.
3. **Always `#{}`**; `${}` only for column names that passed a **whitelist**, MyBatis doesn't protect you from injection with `${}`.

## 1. How do you write a search with optional conditions?

```xml
<select id="search" resultType="User">
  SELECT <include refid="userColumns"/> FROM users
  <where>                                    <!-- drops the leading extra AND -->
    <if test="name != null">AND name LIKE CONCAT('%', #{name}, '%')</if>
    <if test="status != null">AND status = #{status}</if>
  </where>
</select>
<sql id="userColumns">id, name, email, status, created_at</sql>
```

Dynamic SQL in an annotation means wrapping `<script>` inside a Java string: hard to read and easy to get wrong.

## 2. What is `<foreach>` for?

```xml
WHERE id IN
<foreach collection="ids" item="id" open="(" separator="," close=")">#{id}</foreach>
```

It also builds multi-row `INSERT ... VALUES (...), (...)` in one statement. Split into batches of a few hundred to a few thousand rows: drivers and databases limit the parameter count and statement size. An empty list produces `IN ()`, a syntax error, so check first.

## 3. How does `<choose>` differ from several `<if>`s?

| Tag | Branches chosen | Example |
|---|---|---|
| Several `<if>`s | Every true branch | Filter by name **and** status |
| `<choose>/<when>/<otherwise>` | Exactly the first matching branch | Search by email, **or** phone, **or** default to ACTIVE |

## 4. How does `#{}` differ from `${}`?

| | `#{name}` | `${name}` |
|---|---|---|
| How it works | A `PreparedStatement` `?` placeholder | Pastes the raw string into the SQL |
| SQL injection | Safe | Yes |
| Use for | Every value | Column or table names that can't be bound |

Dynamic sorting is where `${}` usually shows up. Don't paste it from the request; map it through a **whitelist** with `<choose>`:

```xml
ORDER BY <choose>
  <when test="sort == 'name'">name</when>
  <otherwise>id</otherwise>
</choose>
```

## Follow-up questions

- **Update only non-null fields?** Use `<set>` + `<if>`: it drops the trailing comma.
- **Fastest way to insert tens of thousands of rows?** `ExecutorType.BATCH` (JDBC batching) is usually more stable than one giant `<foreach>`; on MySQL turn on `rewriteBatchedStatements=true`.
- **Annotations and XML in one mapper?** Yes, as long as each method is declared in only one place.
- **Trap:** "MyBatis prevents SQL injection by itself." Only with `#{}`; `${}` is string concatenation.
