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

**Never store `EnumType.ORDINAL`** (the constant's position). Store **a fixed code** per constant through an `AttributeConverter`, and return that same code from the API.

| How it is stored | Insert / reorder constants | Rename a constant |
|---|---|---|
| `ORDINAL` | old rows **silently change meaning** | safe |
| `STRING` | safe | needs an `UPDATE` |
| `code` + converter | safe | safe |

**3 points to say:**

1. No `ORDINAL`; store a stable code.
2. Adding an enum value can break old clients.
3. Never reuse an old code for a new meaning.

## 1. Why is `ORDINAL` dangerous?

Like numbering seats by arrival order: squeeze someone in at the front and everyone's number shifts. Insert `PENDING` first and the old `0` (which was `PAID`) now reads as `PENDING`, with no error at all.

```java
public enum OrderStatus {
    PENDING("P"), PAID("A"), CANCELLED("C");
    private final String code;
    OrderStatus(String code) { this.code = code; }
    @JsonValue public String code() { return code; }
}
```

## 2. How do you change an enum that already has data?

| Change | Safe way |
|---|---|
| Add a value | deploy code that **reads** it before code that **writes** it |
| Rename a constant | no effect when you store `code` |
| Remove a value | deprecate → migrate data → remove |

## 3. Does adding a value to the API break clients?

Yes, for strict clients: Jackson fails on an unknown value by default. Clients should fall back to `UNKNOWN` (`@JsonEnumDefaultValue`, with `READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE` enabled); the server should announce new values first.

## Follow-up questions

- **Can you store an `EnumSet` as a bitmask?** It depends on position just like `ORDINAL`; a join table or an array is easier to maintain.
- **Is `EnumMap` using ordinals a problem?** No, it only lives in memory and is never stored.
- **Trap:** "Adding an enum value is always backward compatible." Strict clients will fail.
