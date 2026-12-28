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

`resultType` maps columns to fields by name on its own, which suits flat results. `resultMap` is a mapping you declare by hand, for names that differ or child lists built from a JOIN.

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

## 1. `resultType` gives null when column and field names differ

The column is `user_name` and the field is `userName`. `resultType` compares names, finds no match and skips it, so the field stays `null` with no error or warning. One setting fixes this for the whole app:

```yaml
mybatis:
  configuration:
    map-underscore-to-camel-case: true   # user_name → userName
```

If the names are completely different, use an alias in the SQL. When a flat result already matches by name, stay with `resultType` and skip the extra XML.

## 2. Merge JOIN rows with `<id>` and `<collection>`

A user with three orders comes back from the JOIN as three rows, each repeating the user. `resultType` would give you three separate objects. To merge them, declare:

```xml
<resultMap id="UserWithOrders" type="User">
  <id property="id" column="user_id"/>          <!-- key for merging rows -->
  <collection property="orders" ofType="Order">
    <id property="id" column="order_id"/>
  </collection>
</resultMap>
```

Rows with the same `user_id` go into one `User`, and each `order_id` adds an element to `orders`. For the other direction, an order that belongs to one user, use `<association>`.

Once there is a nested mapping, MyBatis stops mapping the remaining columns for you. Declare each `<result>`, or set `autoMapping="true"`.

## 3. Use aliases when both tables have an `id` column

Given two columns with the same name, JDBC returns the first, so `Order` ends up with the `User`'s id. Aliases such as `user_id` and `order_id` above solve it. Don't leave out the `<id>` tag either: without it MyBatis compares every mapped column, which is slow and can merge the wrong rows.

## Follow-up questions

- **Can you map into a Java `record`?** Yes, through `<constructor>` in the `resultMap`.
- **A JOIN with a collection plus `LIMIT`?** `LIMIT` counts joined rows; page the parent ids first.
- **Trap:** Rename a DB column and forget the mapping, and the code still compiles and the app still runs, only the field turns `null`. You need a test against a real DB.
