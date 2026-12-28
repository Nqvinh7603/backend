---
title: "How do you store enums in the database and expose them in a REST API so they can evolve safely?"
level: mid
access: pro
order: 140
subtopic: setup-mapping
tier: extended
tags: [enum, database, api, jackson]
posts: [enum-trong-database-va-api]
related: [sealed-interface-vs-enum, layered-architecture-entity-dto, factory-method-vs-abstract-factory]
quiz:
  question: "The `status` column is stored with `EnumType.ORDINAL`. A developer inserts `PENDING` at the start of the `OrderStatus` enum. What happens to old data?"
  options:
    - "It silently changes meaning: old numbers now point to other constants"
    - "Hibernate throws on read because the ordinal does not match"
    - "Nothing, Hibernate stores the constant name alongside for checking"
    - "Only new rows are affected; old rows keep their meaning"
  answer: 0
  why: "`ORDINAL` stores the constant's position; inserting a constant shifts every later position with no error. Storing a stable code via an `AttributeConverter` does not depend on order."
  wrong:
    - "The old number is still a valid ordinal in the new enum, so Hibernate reads it without complaint, just as another constant."
    - "`ORDINAL` stores only a number in the column; no constant name is kept alongside to compare against."
    - "Old rows are the ones hurt: the number in the DB stays the same while the constant behind it has shifted by one."
---

## Short answer

Store a fixed code for each constant through an `AttributeConverter`, and return the same code from the API. Don't store the position (`EnumType.ORDINAL`).

| How it is stored | Insert / reorder constants | Rename a constant |
|---|---|---|
| `ORDINAL` | old rows **silently change meaning** | safe |
| `STRING` | safe | needs an `UPDATE` |
| `code` + converter | safe | safe |

**3 points to say:**

1. No `ORDINAL`; store a stable code.
2. Adding a value can break old clients.
3. Never reuse an old code for a new meaning.

## 1. Inserting `PENDING` first changes what `PAID` orders mean

At first `PAID` was the first constant, so the `status` column stored `0`. Later someone added `PENDING` ahead of it. The `0` in the DB hasn't moved, but Hibernate now reads it as `PENDING`: paid orders turn into waiting ones, with no error at all.

Give each constant its own code and declaration order stops mattering:

```java
public enum OrderStatus {
    PENDING("P"), PAID("A"), CANCELLED("C");
    private final String code;
    OrderStatus(String code) { this.code = code; }
    @JsonValue public String code() { return code; }
}
```

An `AttributeConverter` writes `code` to the column and maps it back on read. `@JsonValue` makes the JSON return `"A"` as well.

## 2. Adding a constant: deploy the reader before the writer

During a rolling deploy the old and new versions run side by side. If the new one writes code `"R"` and the old one doesn't know it, the old one fails on read. Ship a version that can read `"R"` first, let it reach every instance, then turn on the writing.

Removing a constant goes the other way: stop writing it, migrate old rows to another code, and only then delete it from the code.

## 3. Jackson fails when a client meets an unknown enum value

A Java client reading JSON with the new code fails while deserializing. On the client side, add an `UNKNOWN` constant marked `@JsonEnumDefaultValue` and enable `READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE`. On the server side, announce new values before adding them.

## Follow-up questions

- **Can you store an `EnumSet` as a bitmask?** It depends on position just like `ORDINAL`. A join table or an array column is easier to maintain.
- **Is `EnumMap` using ordinals a problem?** No, because it only lives in memory.
- **Trap:** Treating a new enum value as a harmless change. The server is fine, while an old app on a customer's phone breaks on the first order with the new code.
