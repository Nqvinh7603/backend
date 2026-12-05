---
title: "MyBatis with Spring Boot: mappers, #{} vs ${}, resultMap"
description: "What MyBatis is and how it differs from JPA, how a mapper interface runs SQL, #{} vs ${} and SQL injection, mapping columns to fields with camelCase or a resultMap, and when to pick MyBatis."
date: 2026-12-05
area: database
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [mybatis, spring-boot, sql-mapper, sql-injection, resultmap]
---

> **MyBatis** series: **1. Mappers, #{} and resultMap** · [2. Dynamic SQL, N+1, caching, batching, paging](/en/posts/mybatis-nang-cao-dynamic-sql-cache-batch)

:::summary
```mermaid
flowchart TB
  C["Service calls userMapper.findById(7)"] --> P["Proxy created by MyBatis"]
  P --> K["Find SQL by namespace + id"]
  K --> S["PreparedStatement: WHERE id = ?"]
  S --> R["Map columns to fields"]
  R --> O["Return a User object"]
```

- **MyBatis** is a **SQL mapper**: you write the SQL, MyBatis binds parameters and maps results into objects.
- You only write a `@Mapper` interface. MyBatis builds a **proxy** that runs the SQL whose `namespace` + `id` match it.
- `#{}` becomes a `PreparedStatement` `?`, which is safe. `${}` pastes the raw string into SQL and invites **SQL injection**.
- Column `created_at` does not reach field `createdAt` by itself: enable camelCase or write a **resultMap**, or the field stays `null` silently.
- Pick MyBatis for complex SQL, an existing schema, or DBA-reviewed queries. Pick JPA when most work is CRUD.

**Read on if:** your project has `*Mapper.xml` files, or you are about to review a mapper an AI wrote.
:::

## 1. The problem

A bank project has an 80-column table, reports that join 6 tables, and a DBA who reviews every query before production. JPA generates SQL, so there is nothing to review up front. Plain JDBC means reading an 80-column `ResultSet` by hand.

## 2. Key idea

**MyBatis** sits between JDBC and JPA. You write the SQL. MyBatis does the repetitive part: create the statement, bind parameters, turn rows into objects. It does not track object changes and does not generate SQL.

### 2.1 What does one query pass through?

| Part | What it does | Example |
| --- | --- | --- |
| **Mapper interface** | declares Java methods | `User findById(long id)` |
| **Mapper XML** | holds the SQL; `namespace` is the interface's full name | `<select id="findById">` |
| **SqlSession** | a working session with the DB that runs each statement | Spring manages it via `SqlSessionTemplate` |
| **resultMap** | rules for mapping columns to fields | `user_name` → `userName` |

The method name must match the `id` in XML. One wrong letter and the call fails with `Invalid bound statement (not found)`.

### 2.2 How does `#{}` differ from `${}`?

- **`#{status}`**: becomes a `?` and the value is sent separately. The DB never treats the value as a command. Use it for every value.
- **`${sort}`**: pastes the raw string into SQL. `sort = "id; DROP TABLE users"` becomes a second statement.
- Use `${}` only for column or table names, and only after a **whitelist** (list of allowed values) check in Java.

### 2.3 MyBatis or JPA?

| Tool | Use when | Don't use when |
| --- | --- | --- |
| MyBatis | multi-join reports, an existing schema with odd column names, DBA-reviewed SQL | most work is simple CRUD |
| JPA | CRUD over dozens of tables, the team owns the schema | you need control over every query and DB hint |

Both can live in one project: JPA for CRUD, MyBatis for reports.

## 3. In Java

Add `mybatis-spring-boot-starter`. Boot builds the `SqlSessionFactory` from the `DataSource` and scans interfaces marked `@Mapper`.

```java
@Mapper
public interface UserMapper {
    @Select("SELECT id, user_name, status FROM users WHERE id = #{id}")
    User findById(long id);                // real SQL: ... WHERE id = ?

    @Select("SELECT id, user_name FROM users WHERE status = #{status} ORDER BY ${sort}")
    List<User> findByStatus(@Param("status") String status,
                            @Param("sort") String sort); // ${sort}: whitelisted values only

    @Insert("INSERT INTO users(user_name, status) VALUES (#{userName}, #{status})")
    int insert(User user);                 // returns rows affected: 1
}

// application.yml: mybatis.configuration.map-underscore-to-camel-case: true
// with it: user_name → userName; without it: userName = null, no error
User u = userMapper.findById(7);           // User[id=7, userName=an, status=ACTIVE]
```

Long or conditional SQL moves to an XML file; the call stays the same. Other languages: Go has `sqlx` and `sqlc`; Node.js has Knex; same idea of "hand-written SQL, the library maps results".

## 4. Working with AI

**Delegate to AI:** CRUD mapper XML, a `resultMap` for wide tables, `@MybatisTest` tests running on Testcontainers.

**Check in AI-written code:**

- [ ] No `${}` takes a value from the request: `grep -rn '\${' src/main/resources/mapper`.
- [ ] The XML `namespace` is the interface's full name and each `id` matches a method name.
- [ ] A test reads a row back and asserts every field is non-`null`.
- [ ] `SELECT` lists the columns it needs, no `SELECT *` on an 80-column table.

## 5. Exercises

### Exercise 1: A "safe" sort

The AI wrote `ORDER BY ${sort} ${dir}` with the note: "safe because `sort` comes from a dropdown in the UI". Is it? How do you fix it?

::::deep[Solution to Exercise 1]
No. The dropdown only limits the browser; anyone can send `sort=id;DROP TABLE users` with `curl`. Fix it with a whitelist in Java:

```java
String col = Map.of("name", "user_name", "created", "created_at").getOrDefault(sort, "id");
String d = "desc".equalsIgnoreCase(dir) ? "DESC" : "ASC";
```

Only the checked `col` and `d` reach `${}`. Test: sending `sort=id;DROP TABLE users` still sorts by `id`.
::::

### Exercise 2: A field that is always `null`

The API returns `"createdAt": null` for every user, although the DB has values. The SQL is `SELECT id, created_at FROM users`. The log shows no error. Diagnose and fix.

::::deep[Solution to Exercise 2]
MyBatis maps by name. Column `created_at` does not match field `createdAt`, so it is skipped without an error. Fix it one of three ways: enable `map-underscore-to-camel-case: true`, alias `created_at AS createdAt`, or write an explicit `resultMap`. Add a test that asserts every field is non-`null` after a read.
::::

## Summary

- MyBatis: you write the SQL, it binds parameters and maps results.
- A mapper interface and its XML are joined by `namespace` + `id`.
- `#{}` for every value; `${}` only for whitelisted column names.
- A column that matches no field leaves it `null` silently: enable camelCase or use a resultMap.

Read more: [Advanced MyBatis](/en/posts/mybatis-nang-cao-dynamic-sql-cache-batch).

## Useful phrases for interviews

- "MyBatis is a SQL mapper, not a full ORM: we write the SQL and it maps the results."
- "MyBatis generates a proxy for each mapper interface and looks statements up by namespace plus id."
- "`#{}` binds a parameter, so the value is never parsed as SQL; `${}` is plain string substitution."
- "Sort columns go through a whitelist before they ever reach a `${}`."
- "When column names don't follow camelCase, we map them explicitly with a result map."
