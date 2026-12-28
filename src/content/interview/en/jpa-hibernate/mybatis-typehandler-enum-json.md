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

A TypeHandler converts between a Java type and a DB column type. MyBatis ships them for common types and enums; enums with custom codes, JSON and arrays need one you write.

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

## 1. Put `PENDING` at the top of the enum and old orders change status

`EnumOrdinalTypeHandler` stores a constant's position, so `ACTIVE` in first place becomes 0. Someone inserts `PENDING` above it, and from that deploy on every old 0 reads as `PENDING`. The app reports no error.

The default `EnumTypeHandler` stores the text `"ACTIVE"`, so reordering is harmless and only renaming a constant breaks it. For most tables the default is enough. When another system shares the DB, or names change often, write a handler that stores a fixed code such as `"A"`.

## 2. An `address` column that holds JSON

Extend `BaseTypeHandler<Address>`. Writing turns the object into a string, reading does the reverse:

```java
public void setNonNullParameter(PreparedStatement ps, int i, Address a, JdbcType t) throws SQLException {
  ps.setString(i, toJson(a));                    // {"city":"HN"}
}
public Address getNullableResult(ResultSet rs, String col) throws SQLException {
  return fromJson(rs.getString(col));            // Address[city=HN]
}
```

`toJson` and `fromJson` call Jackson's `writeValueAsString` and `readValue`. There are two more `getNullableResult` overloads, by column index and from a `CallableStatement`, written the same way.

A PostgreSQL `jsonb` column does not accept `setString`; use `ps.setObject(i, json, Types.OTHER)`.

## 3. Telling MyBatis where the handler is

Set `mybatis.type-handlers-package: com.shop.handler` and every `Address` field in the app uses it. If only one column needs it, name it on the spot: `#{address, typeHandler=com.shop.AddressHandler}` for writes, and `typeHandler` on the `<result>` in the `resultMap` for reads.

## Follow-up questions

- **Does the handler deal with `null`?** `BaseTypeHandler` handles `null`; you only write the non-`null` part.
- **Jackson exceptions?** Jackson 3 (Spring Boot 4) throws unchecked ones, and `BaseTypeHandler` reports them with the column name. Jackson 2 throws checked ones, so wrap them in `SQLException`.
- **Trap:** Choosing ordinals to save a few bytes per row. When the enum order changes, the data is wrong and no log tells you.
