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

You join a bank project. The customer table has 80 columns, the monthly report joins 6 tables, and every query has to be reviewed by the DBA before production. With JPA the SQL is generated at runtime, so there is nothing to hand over for review. With plain JDBC you read each of those 80 columns out of a `ResultSet` yourself.

MyBatis sits between the two. You write the SQL, and it binds the parameters, runs the statement and turns each row into an object. It doesn't watch your objects and save them the way JPA does: to change a row, you write the `UPDATE` for it.

## Writing a mapper interface with @Mapper and @Select

Add `mybatis-spring-boot-starter` (the 4.x line for Spring Boot 4), then write an interface:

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

No class implements `UserMapper`. At startup MyBatis creates a proxy, and when you call a method it looks up the SQL that belongs to it and runs that.

```mermaid
flowchart TB
  C["Service calls userMapper.findById(7)"] --> P["Proxy created by MyBatis"]
  P --> K["Find SQL by namespace + id"]
  K --> S["PreparedStatement: WHERE id = ?"]
  S --> R["Map columns to fields"]
  R --> O["Return a User object"]
```

## Turning on map-underscore-to-camel-case to avoid null fields

The first run very often looks like this: `id` is right, `status` is right, `userName` is `null`. MyBatis matches columns to fields by name. The column is `user_name`, the field is `userName`, it treats them as two different names and skips the column without a warning.

Turning on `map-underscore-to-camel-case`, as in the code above, fixes nearly all the columns. For abbreviated names like `cust_nm`, use an alias in the `SELECT`, or write a `resultMap` if several queries need it. With an 80-column table, have a test that reads one row back and checks that every field is non-`null`, because it is easy to miss one when checking by eye.

Be careful when `User` is a record. By default MyBatis then calls the constructor and fills it in the order of the columns in the `SELECT`, ignoring names. `findByStatus` above only selects two columns, so it would throw, and if you swap two columns of the same type the data goes into the wrong fields without any error. I use plain classes for MyBatis results.

## Telling #{} from ${} to prevent SQL injection

In `findByStatus`, `#{status}` becomes a `?` and the value is sent separately, so whatever the user types, the database only ever compares it as a string. `${sort}` is copied into the statement as is. If someone sends `id; DROP TABLE users`, the SQL string now holds two statements. The PostgreSQL driver runs both. MySQL blocks that by default, but an attacker can still put a subquery into the `ORDER BY` to probe your data.

So every value uses `#{}`. Keep `${}` for column and table names, where a `?` isn't allowed, and check them against a list of allowed names written in Java. When you review code, search the mappers for every `${` and trace where the value comes from.

## Moving long SQL into an XML mapper file

A 6-table join inside an annotation is hard to read and hard to send to a DBA. Move it to `UserMapper.xml` and the calling code stays the same. The file's `namespace` must be the full name of the interface, and the tag's `id` must equal the method name. Get one letter wrong, or put the file somewhere `mybatis.mapper-locations` doesn't look, and you only find out on the first call: `Invalid bound statement (not found)`. Optional conditions, bulk inserts and paging are in [part 2](https://steelreed.com/en/posts/mybatis-nang-cao-dynamic-sql-cache-batch/).

## Choosing between MyBatis and JPA for a project

With a few dozen tables your own team designed and mostly create, update and delete, JPA needs far less code. MyBatis is worth it when the schema already exists with strange column names, when reports have many joins, or when SQL must be reviewed first, as in the project above.

You can use both in one app, JPA for the everyday writes and MyBatis for the reports. Just remember that MyBatis can't see changes JPA is still holding in memory, so within one transaction call `flush()` before you call the mapper.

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
