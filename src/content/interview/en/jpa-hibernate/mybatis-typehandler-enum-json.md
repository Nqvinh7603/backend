---
title: "What is a TypeHandler in MyBatis for? How do you store enums and JSON columns?"
level: mid
access: pro
order: 670
subtopic: mybatis
tags: [mybatis, typehandler, enum, json]
posts: [mybatis-co-ban-spring-boot]
related: [enum-persistence-db-api, mybatis-resulttype-vs-resultmap]
quiz:
  question: "Enum `Status` is stored with `EnumOrdinalTypeHandler` (0, 1, 2). The team inserts `PENDING` at the top of the enum. What happens to old data?"
  options:
    - "It reads wrong: every old number now points to a different constant"
    - "Nothing changes: MyBatis also stores the enum name"
    - "Startup fails because the enum order changed"
    - "MyBatis runs a migration to renumber old rows"
  answer: 0
  why: "The ordinal is the position in the enum. A new constant at the top shifts every position by one, so the old 0 now reads as `PENDING`. Storing the name (the default) or a fixed code is safe."
  wrong:
    - "`EnumOrdinalTypeHandler` stores only the number. Storing the name is what the default `EnumTypeHandler` does."
    - "MyBatis does not check enum order against the data at startup; the app runs normally and reads wrong values silently."
    - "MyBatis only maps data and has no migration mechanism; renumbering old rows takes a migration you write yourself."
---

## Short answer

A **TypeHandler** converts between a Java type and a DB column type. MyBatis ships them for common types; enums with custom codes, JSON and arrays need your own.

```mermaid
flowchart TD
  J["Java field: Status.ACTIVE"] -->|"write: setParameter"| H["TypeHandler"]
  H --> D["DB column: 'A'"]
  D -->|"read: getResult"| H2["TypeHandler"]
  H2 --> J2["Java field: Status.ACTIVE"]
```

**3 points to say:**

1. By default an enum is stored by name (`EnumTypeHandler`).
2. Never store the ordinal: adding a constant breaks old data.
3. JSON needs a custom handler that uses Jackson.

## 1. How should an enum be stored?

Like an airport code: "SGN" stays the same even if the airport list is reordered.

| Approach | Stores | Risk |
| --- | --- | --- |
| `EnumTypeHandler` (default) | `"ACTIVE"` | renaming a constant breaks it |
| `EnumOrdinalTypeHandler` | `0` | inserting or reordering breaks it |
| Custom handler | a fixed code `"A"` | the safest |

## 2. How do you write a handler for a JSON column?

Extend `BaseTypeHandler<T>`, write with `writeValueAsString`, read with `readValue`:

```java
public void setNonNullParameter(PreparedStatement ps, int i, Address a, JdbcType t) throws SQLException {
  ps.setString(i, toJson(a));                    // {"city":"HN"}
}
public Address getNullableResult(ResultSet rs, String col) throws SQLException {
  return fromJson(rs.getString(col));            // Address[city=HN]
}
```

PostgreSQL `jsonb` needs `ps.setObject(i, json, Types.OTHER)`.

## 3. Where do you register a handler?

- App-wide: `mybatis.type-handlers-package: com.shop.handler`.
- One column: `#{address, typeHandler=com.shop.AddressHandler}` or on a `<result>` in a `resultMap`.

## Follow-up questions

- **Does the handler deal with `null`?** `BaseTypeHandler` handles `null`; you only write the non-`null` part.
- **Jackson exceptions?** Wrap them in `SQLException` so the error names the column.
- **Trap:** "Ordinals save space, so they are better." You save a few bytes and pay with wrong reads.
