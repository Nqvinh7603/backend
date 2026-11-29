---
title: "How do you store enums in the database and expose them in a REST API so they can evolve safely?"
level: senior
access: pro
order: 540
subtopic: clean-code
tags: [enum, database, api, jackson]
posts: [enum-trong-database-va-api]
related: [sealed-interface-vs-enum, layered-architecture-entity-dto, factory-method-vs-abstract-factory]
---

## Short answer

**Never use `EnumType.ORDINAL`**: inserting or reordering constants makes old data **silently change meaning**. Use `EnumType.STRING`, or better **a separate stable code** (`code`) decoupled from the Java constant name, mapped with an `AttributeConverter`. The same goes for APIs: serialize with a stable code (`@JsonValue`), and **treat adding an enum value to a response as a change that can break clients**.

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

## Summary

- No ORDINAL; prefer a stable code + `AttributeConverter`.
- APIs serialize the code; adding values can break clients.
- Deploy readers before writers; never reuse old codes.
- Bitmasks carry the same risk as ORDINAL.

## Follow-up questions

- **Is it a problem that `EnumMap`/`EnumSet` use ordinals?** No, they're in memory only and never persisted.
- **Status enums with transition rules?** Put a `canTransitionTo` method on the enum.
- **A general API principle?** Postel's law: clients accept liberally, servers send strictly.
- **Trap:** "Adding an enum value is backward compatible." With strict consumers, it breaks clients.
