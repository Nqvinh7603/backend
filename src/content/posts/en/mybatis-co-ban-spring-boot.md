---
title: "MyBatis with Spring Boot: mappers, #{} vs ${}, resultMap"
description: "An 80-column table, reports that join 6 tables, and a DBA who reviews every query. Writing the first MyBatis mapper for a project like that, meeting a field that is null with no error, the SQL injection hole in ${}, and the cases where JPA is still less work."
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
With MyBatis you write the SQL yourself, and it binds the parameters and turns the result into objects. Every value goes through `#{}`; `${}` copies the raw string into the statement, so keep it for column names you have checked against a list. When a column name doesn't match a field name the field stays `null` without a word, so turn on `map-underscore-to-camel-case` from day one.
:::

A banking project has a customer table with 80 columns, a monthly report joining 6 tables, and a DBA who approves every SQL statement. JPA generates SQL at run time, so there is nothing ready to approve. With plain JDBC you read each column yourself. MyBatis sits in between: you write the SQL, and it binds parameters, runs it and turns rows into objects.

## Writing a mapper interface with @Mapper and @Select

**You only write an interface with the SQL. MyBatis creates a proxy at startup and runs the SQL that belongs to the method you call.**

Add `mybatis-spring-boot-starter` (the 4.x line for Spring Boot 4), then write:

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
User u = userMapper.findById(7);           // User(id=7, userName=an, status=ACTIVE)
```

```mermaid
flowchart TB
  C["Service calls userMapper.findById(7)"] --> P["Proxy created by MyBatis"]
  P --> K["Find SQL by namespace + id"]
  K --> S["PreparedStatement: WHERE id = ?"]
  S --> R["Map columns to fields"]
  R --> O["Return a User object"]
```

MyBatis doesn't save objects for you like JPA. To change a row, write an `UPDATE` for it.

## Turning on map-underscore-to-camel-case to avoid null fields

**MyBatis matches columns to fields by name. When the names differ, the field is `null` with no warning.**

| Case | What to do |
| --- | --- |
| `user_name` and `userName` | Turn on `map-underscore-to-camel-case` |
| Abbreviated names like `cust_nm` | Add an alias in the `SELECT`, or a `resultMap` if several queries use it |
| A table with 80 columns | Write a test that reads a row back and checks every field is not `null` |

If `User` is a record, MyBatis by default matches by column order and ignores names. `findByStatus` selects two columns, so it throws, and swapping two columns of the same type silently puts data in the wrong fields. I use a normal class.

## Telling #{} from ${} to prevent SQL injection

**Use `#{}` for every value. `${}` is copied into the SQL as is, so keep it for column and table names checked against an allowlist.**

| Syntax | Becomes | A user sends `id; DROP TABLE users` |
| --- | --- | --- |
| `#{status}` | A `?`, with the value sent separately | Just a string to compare |
| `${sort}` | Text inside the SQL | PostgreSQL runs both statements. MySQL blocks that by default, but a subquery can still go into `ORDER BY` to probe your data |

A `?` can't stand for a column or table name, so check those against a list in Java. When reviewing code, search the mappers for `${` and trace each value.

## Moving long SQL into an XML mapper file

**Move long SQL into `UserMapper.xml`, where it is easier to read and to send to a DBA. The calling code stays the same.**

Three things must match, or you get `Invalid bound statement (not found)` only when the method is called:

- `namespace` is the full name of the interface.
- The tag's `id` equals the method name.
- The file is where `mybatis.mapper-locations` points.

Optional conditions, bulk inserts and paging are in [part 2](https://steelreed.com/en/posts/mybatis-nang-cao-dynamic-sql-cache-batch/).

## Choosing between MyBatis and JPA for a project

**Choose JPA when most of the work is create, update and delete. Choose MyBatis when the SQL is complex or needs approval.**

| Project | Choose |
| --- | --- |
| A few dozen tables your team designed, mostly create, update, delete | JPA, with much less code |
| An existing schema with odd column names, reports with many joins, SQL that needs approval | MyBatis |
| Both kinds of work | JPA for create, update, delete and MyBatis for reports |

With both in one transaction, call `flush()` before the mapper, because MyBatis can't see changes JPA still holds in memory.

## Exercises

### Exercise 1: Check an ORDER BY built with ${}

The AI wrote `ORDER BY ${sort} ${dir}` with the note: "safe because `sort` comes from a dropdown in the UI". Do you agree? How do you fix it?

::::deep[Solution to Exercise 1]
No. The dropdown only limits people using the browser, while anyone with `curl` can send `sort=id;DROP TABLE users`. Turn the incoming value into a column name you wrote yourself:

```java
String col = Map.of("name", "user_name", "created", "created_at").getOrDefault(sort, "id");
String d = "desc".equalsIgnoreCase(dir) ? "DESC" : "ASC";
```

Only `col` and `d` may reach `${}`. Test it by sending exactly that attack string: the result should still be sorted by `id`.
::::

### Exercise 2: Find out why `createdAt` is always `null`

The API returns `"createdAt": null` for every user, although the database has values. The SQL is `SELECT id, created_at FROM users` and the log shows no error. What is going on, and where do you fix it?

::::deep[Solution to Exercise 2]
The column is called `created_at` and the field `createdAt`. They don't match, so the column is skipped. Turning on `map-underscore-to-camel-case: true` fixes it for the whole app, so do that first. If only one query is affected, use an alias, `created_at AS createdAt`, or write a `resultMap`.

Then add a test that checks every field is non-`null` after a read, so a column added later doesn't hit the same problem.
::::

## Useful phrases for interviews

- "MyBatis is a SQL mapper, not a full ORM: we write the SQL and it maps the results."
- "MyBatis generates a proxy for each mapper interface and looks statements up by namespace plus id."
- "`#{}` binds a parameter, so the value is never parsed as SQL; `${}` is plain string substitution."
- "Sort columns go through a whitelist before they ever reach a `${}`."
- "When column names don't follow camelCase, we map them explicitly with a result map."
