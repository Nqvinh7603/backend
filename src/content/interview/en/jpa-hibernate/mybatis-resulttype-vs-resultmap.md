---
title: "How do resultType and resultMap differ in MyBatis? How do you map nested objects and collections?"
level: junior
access: free
order: 620
subtopic: mybatis
tags: [mybatis, result-mapping]
posts: [orm-va-jpa]
related: [mybatis-dynamic-sql-xml-vs-annotation, mybatis-n-plus-one-nested-select, jpa-vs-hibernate-vs-jdbc-mybatis]
quiz:
  question: "A JOIN query returns each order with many items; you want an `Order` with a `List<Item>`. What do you use?"
  options:
    - "`resultType` of `Order`; MyBatis groups rows by column name"
    - "A `resultMap` with `<id>` and a `<collection>` for items"
    - "`resultType` with `map-underscore-to-camel-case` enabled"
    - "Two nested `resultType`s via `<include>`"
  answer: 1
  why: "`resultType` only maps flat rows by column name and cannot build a collection. A `resultMap` with `<collection>` builds the list, and `<id>` tells MyBatis which rows belong to the same `Order`."
---

## Short answer

**`resultType`** lets MyBatis **map by name**, column to field, fitting **flat** results. **`resultMap`** is a **hand-declared** mapping for mismatched names, type conversion, or building **nested objects** and **collections** from a JOIN.

```mermaid
flowchart TD
  Q{"Flat result,<br/>columns match fields?"} -->|"yes, or camelCase on"| T["resultType"]
  Q -->|"no"| R["resultMap"]
  R --> I["id: merges JOIN rows"]
  R --> A["association: nested object"]
  R --> C["collection: child list"]
```

**3 points to say:**

1. Turn on **`map-underscore-to-camel-case`** and `user_name` maps to `userName`, removing most reasons to write a `resultMap`.
2. **`resultMap`** is for mismatched names, `TypeHandler`s (enum, JSON), and **`<association>`/`<collection>`** from a JOIN.
3. **`<id>`** decides how JOIN rows are merged; duplicate column names need an **alias**, or fields end up `null` or overwritten.

## 1. When is `resultType` enough?

```xml
<select id="findById" resultType="com.acme.User">
  SELECT id, user_name, created_at FROM users WHERE id = #{id}
</select>
```

```yaml
mybatis:
  configuration:
    map-underscore-to-camel-case: true   # user_name → userName, created_at → createdAt
```

Without this flag and without aliases (`user_name AS userName`), the field gets **`null` with no error**.

## 2. How do you map relationships from one JOIN?

```xml
<resultMap id="UserWithOrders" type="User">
  <id property="id" column="user_id"/>                <!-- key for merging rows -->
  <result property="name" column="user_name"/>
  <collection property="orders" ofType="Order">
    <id property="id" column="order_id"/>
    <result property="total" column="order_total"/>
  </collection>
</resultMap>
```

The JOIN returns **many rows per user**; MyBatis uses **`<id>`** to merge them into one `User` with a `List<Order>`. For many-to-one (order → customer) use `<association>`.

## 3. Which do you choose?

| Situation | Use |
|---|---|
| Column names match fields (or camelCase is on) | `resultType` |
| Counts, sums | `resultType="long"` |
| No class needed | `resultType="map"` |
| Type conversion, `TypeHandler` (enum, JSON) | `resultMap` |
| Nested objects, collections from a JOIN | `resultMap` + `<association>`/`<collection>` |

## 4. Where do people get `resultMap` wrong?

- **Missing `<id>`**: MyBatis has to compare every column to merge rows, slower and easy to merge wrongly.
- **Duplicate column names** across two tables (`id`, `name`): alias them (`u.id AS user_id`), or the later table overwrites the earlier one.
- **Changing the schema but forgetting the `resultMap`**: no compile-time error; test mappers against a real DB (Testcontainers).

## Follow-up questions

- **Can you map into a Java `record`?** Yes, via `<constructor>` with `<idArg>`/`<arg>` in the `resultMap`.
- **A JOIN with a collection plus `LIMIT`?** `LIMIT` counts JOIN rows, not parent users; paginate the parent ids first.
- **Are extra columns in the SELECT harmful?** No error, but wasted bandwidth; list columns instead of `SELECT *`.
- **Trap:** "A `null` field means the DB has no data." Very often the column name just doesn't match the field.
