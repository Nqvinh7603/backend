---
title: "How do resultType and resultMap differ in MyBatis? How do you map nested objects and collections?"
level: junior
access: pro
order: 630
subtopic: mybatis
tags: [mybatis, result-mapping]
posts: [mybatis-co-ban-spring-boot]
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
  wrong:
    - "`resultType` maps each row to its own object by column name; it does not fold several rows into one `Order`."
    - "That setting only maps names like `order_id` to `orderId`; the result is still flat, with no list."
    - "`<include>` reuses SQL fragments declared with `<sql>`; it cannot nest result types inside each other."
---

## Short answer

**`resultType`** lets MyBatis **map columns to fields by name** on its own, fine for flat results. **`resultMap`** is a **hand-declared** mapping, used when names differ or you need **nested objects** and **child lists** built from a JOIN.

```mermaid
flowchart TD
  Q{"Flat result,<br/>columns match fields?"} -->|"yes"| T["resultType"]
  Q -->|"no"| R["resultMap"]
  R --> I["id: merge JOIN rows"]
  R --> C["collection: child list"]
```

**3 points to say:**

1. Turn on `map-underscore-to-camel-case` to need fewer `resultMap`s.
2. Building a child `List` from a JOIN needs a `resultMap`.
3. `<id>` decides how JOIN rows are merged.

## 1. When is `resultType` enough?

Like filling a form by box name: when the column name matches the field name, it just fits.

```yaml
mybatis:
  configuration:
    map-underscore-to-camel-case: true   # user_name → userName
```

Without this flag or an alias, the field gets `null` **with no error at all**.

## 2. How do you map a child list from a JOIN?

```xml
<resultMap id="UserWithOrders" type="User">
  <id property="id" column="user_id"/>          <!-- key for merging rows -->
  <collection property="orders" ofType="Order">
    <id property="id" column="order_id"/>
  </collection>
</resultMap>
```

A JOIN returns many rows per user; `<id>` lets MyBatis merge them into one `User` with a `List<Order>`. Many-to-one relations use `<association>`. With a nested mapping the other columns are not auto-mapped: declare `<result>` or set `autoMapping="true"`.

## 3. Where does it usually go wrong?

- No `<id>`: MyBatis compares every column, which is slow and merges wrongly.
- Two tables sharing column names (`id`, `name`): alias them, or both objects get the first table's value (JDBC returns the first column with that name).
- Changing the schema but not the mapping: no compile error, so test against a real DB.

## Follow-up questions

- **Can you map into a Java `record`?** Yes, through `<constructor>` in the `resultMap`.
- **A JOIN with a collection plus `LIMIT`?** `LIMIT` counts joined rows; page the parent ids first.
- **Trap:** "A `null` field means the DB has no data." Very often the column name just does not match the field.
