---
title: "How do you store enums in the database and expose them in a REST API so they can evolve safely?"
level: senior
access: pro
order: 380
tags: [enum, database, api, jackson]
posts: [enum-trong-database-va-api]
related: [sealed-interface-vs-enum, layered-architecture-entity-dto, factory-method-vs-abstract-factory]
---

## Short answer

Never use `EnumType.ORDINAL`: inserting or reordering constants silently changes the meaning of old data. Use `EnumType.STRING`, or better a stable `code` separate from the Java constant name, mapped with an `AttributeConverter`. Same on the API: serialize a stable code (`@JsonValue`), and treat adding an enum value to a response as potentially breaking — clients must tolerate unknown values and the server must announce it first.

## Deep dive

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

### Evolving with existing data
- **Adding** a value: safe for the DB with codes; deploy code that can read the new value *before* code that writes it (rolling deploys run old and new together).
- **Renaming** a Java constant: no impact if you store `code`; with `STRING` you need an `UPDATE` migration.
- **Removing**: deprecate, migrate data, then delete; never reuse an old code for a new meaning.
- DB constraints: `CHECK (status IN (...))` or a lookup table; PostgreSQL native enums are harder to change (adding is easy, removing isn't).

### Is adding an enum value to a REST response a breaking change?
For strictly deserializing clients (Jackson throws on unknown values by default, old mobile apps with exhaustive `switch`es) — **yes**. Design: document that the enum is extensible; clients enable `READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE` with `@JsonEnumDefaultValue UNKNOWN`; the server announces it ahead of time or only returns new values on a new API version. For requests, the server rejects unknown values with a clear 400.

### Storing an EnumSet as a bitmask
Compact (`EnumSet` is internally a `long`), but bits depend on position → the same problem as ORDINAL: assign fixed bits explicitly per constant; it's unreadable by eye and hard to query/index. A join table or an array/JSON column is usually easier to maintain.

## Tips & follow-ups

- `EnumMap`/`EnumSet` are fast because they use ordinal-indexed arrays/bits in memory — safe because nothing is persisted.
- For state machines, put a `canTransitionTo` method on the enum.
- Senior angle: cite Postel's law — clients liberal in what they accept, servers strict in what they send.
- **Common misconception:** "Adding an enum value is backward compatible." With strictly deserializing consumers it breaks clients.
