---
title: "How do you store enums in the database and expose them in a REST API so they can evolve safely?"
level: mid
access: pro
order: 140
subtopic: setup-mapping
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
---

## Short answer

**Don't store `EnumType.ORDINAL`**: store **a stable code** (`code`) separate from the constant's name, mapped with an `AttributeConverter`, and expose that code in the API with `@JsonValue`. Treat **adding an enum value** to a response as a change that can break clients.

| Storage | Inserting / reordering constants | Renaming a Java constant |
|---|---|---|
| `ORDINAL` | old data **silently changes meaning** | safe |
| `STRING` | safe | needs an `UPDATE` migration |
| `code` + `AttributeConverter` | safe | safe |

**3 points to say:**

1. **No `ORDINAL`**; prefer a **stable code** + `AttributeConverter`; an `EnumSet` bitmask carries the same risk as ordinal.
2. The API serializes the code (`@JsonValue`); **adding a value** can break clients that deserialize strictly.
3. Deploy code that **reads** the new value **before** code that **writes** it; **never reuse an old code** for a new meaning.

## 1. What does a stable code look like?

```java
public enum OrderStatus {
    PENDING("P"), PAID("A"), CANCELLED("C");
    private final String code;
    OrderStatus(String code) { this.code = code; }
    @JsonValue public String code() { return code; }
    @JsonCreator public static OrderStatus of(String c) {
        return Arrays.stream(values()).filter(s -> s.code.equals(c)).findFirst()
            .orElseThrow(() -> new IllegalArgumentException("Unknown status " + c));
    }
}
@Converter(autoApply = true)
class OrderStatusConverter implements AttributeConverter<OrderStatus, String> { ... }
```

## 2. How do you evolve an enum once data exists?

| Change | Safe approach |
|---|---|
| Add a value | safe for the DB with codes; deploy code that **reads** the new value **before** code that **writes** it (rolling deploys run old and new together) |
| Rename a Java constant | no impact when storing `code`; with `STRING`, a migration `UPDATE` is needed |
| Remove | deprecate → migrate data → remove; **never reuse an old code** for a new meaning |

DB constraints: `CHECK (status IN (...))` or a lookup table. PostgreSQL native enums are harder to change: adding works, removing isn't easy.

## 3. Is adding an enum value to a REST API a breaking change?

For strict deserializers, **yes**: Jackson throws on unknown values by default, and old mobile apps have exhaustive `switch`es.

- **Document** that the enum may grow.
- **Clients** enable `READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE` with `@JsonEnumDefaultValue UNKNOWN`.
- **The server** announces it in advance, or only returns new values in a new API version.
- **Requests** with unknown values: the server returns a clear 400.

## 4. Can you store an `EnumSet` as a bitmask?

It's compact (an `EnumSet` is a `long` internally), but **bits depend on position**: the same problem as ORDINAL.
- You must assign explicit fixed bits to each constant.
- It's unreadable by eye and hard to query/index.
- **A join table or an array/JSON** is usually easier to maintain.

## Follow-up questions

- **Is it a problem that `EnumMap`/`EnumSet` use ordinals?** No, they're in memory only and never persisted.
- **Status enums with transition rules?** Put a `canTransitionTo` method on the enum.
- **A general API principle?** Postel's law: clients accept liberally, servers send strictly.
- **Trap:** "Adding an enum value is backward compatible." With strict consumers, it breaks clients.
