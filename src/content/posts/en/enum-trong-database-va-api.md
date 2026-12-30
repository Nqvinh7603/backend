---
title: "Enums in production: EnumSet, EnumMap, singletons, databases and API evolution"
description: "Insert PAID in the middle of an enum, and 18,000 shipped orders are suddenly read as paid. How to store an enum so this can't happen, and how to add a value without crashing the old mobile app."
coverIcon: "si:openjdk"
date: 2026-11-17
area: oop-design
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [enumset, enummap, enum-singleton, jpa-enumerated, api-evolution]
---

> **Enums and nested classes** series: [1. Enums are classes](/en/posts/enum-va-nested-class) · **2. Enums in production** · [3. Nested classes and lambdas](/en/posts/nested-class-va-lambda)

:::summary
Inside one JVM, an enum is hard to misuse. Once it reaches a database or an API, the names and the order of its constants become a promise to old data and to clients. Store the name or a code of your own, never the position. Adding a constant needs some thought too, because older clients don't know the new value yet.
:::

::::sheet
### `EnumSet` and `EnumMap` for enum keys
`EnumSet` keeps each constant as one bit, and `EnumMap` is an array indexed by `ordinal()`. Both are faster and smaller than `HashSet` and `HashMap`.

```java
enum Permission { READ, WRITE, DELETE, ADMIN }
Set<Permission> editor =
    EnumSet.of(Permission.READ, Permission.WRITE);
Map<PaymentMethod, Long> totals =
    new EnumMap<>(PaymentMethod.class);
totals.merge(PaymentMethod.CARD, 100L, Long::sum);
// declaration order, no nulls allowed
```

### Writing a singleton with an enum
An enum with exactly one constant is the shortest way to write a **singleton** in plain Java. In Spring, use a bean.

- The JVM makes initialization safe across threads
- Reflection can't create a second object
- Deserialization returns the object that already exists
- It is hard to replace with a fake in tests

### Storing enums in a database with JPA
`EnumType.ORDINAL` stores the position of the constant. Insert `PAID` in the middle of the enum and old `SHIPPED` rows read as `PAID`, with no exception.

| Approach | Advantage | Drawback |
| --- | --- | --- |
| `ORDINAL` | Saves a few bytes | Reordering constants corrupts old data |
| `STRING` | No extra code, readable in SQL | Renaming a constant needs a migration |
| `AttributeConverter` + own code | Free renames, short codes | More code, codes must be unique |

### Adding an enum constant to an API response
An old client using Jackson throws `InvalidFormatException` on an unknown constant, so adding one can be a **breaking change**. Clients need an `UNKNOWN` constant ready for such values.

```mermaid
flowchart TD
  A["Server adds a constant"] --> B{"How does an old client read it?"}
  B -->|"default"| C["InvalidFormatException, whole response fails"]
  B -->|"tolerant reader"| D["UNKNOWN + @JsonEnumDefaultValue"]
  E["Request with unknown value"] --> F["Server returns 400"]
```

### Enum serialization and enum `hashCode()`
By default, Java serialization and Jackson write only the constant's name, not its fields. Rename or remove a constant and old data can't be read back.

- Jackson 3 writes `toString()`, which equals `name()` by default
- `@JsonValue` and `@JsonCreator` put your own code in JSON
- An enum's `hashCode()` changes between JVM runs
- Choose partitions or shards by `name()` or your own code

### Remember
- Don't store enums with `EnumType.ORDINAL`.
- Run the migration before deploying code that writes a new constant.
- Use a CHECK constraint so the database rejects invalid values.
- Don't rename or remove constants your API already returns.
### Interview points
- Why is `EnumMap` faster than `HashMap`? → It is an array indexed by `ordinal()`, with no hashing.
- Should you use `ORDINAL` or `STRING`? → `STRING` or a converter, because reordering constants breaks `ORDINAL`.
- Is adding a response constant breaking? → It can be, because old clients throw `InvalidFormatException`.
### Common mistakes
- Inserting a constant mid-enum with `ORDINAL` storage corrupts old data.
- Storing unknown request values as `UNKNOWN` instead of returning 400.
- Partitioning by an enum's `hashCode()` gives two machines two answers.
::::

The order status enum has `PENDING, SHIPPED`, and the team inserts `PAID` in the middle. Tests are green and the deploy shows no errors. The next day accounting asks why 18,000 orders shipped last month now say "paid". With a bare `@Enumerated`, JPA uses `ORDINAL`, which stores the constant's position: `SHIPPED` was stored as `1`, and position `1` is now `PAID`.

## Storing enums with `EnumType.STRING` or an `AttributeConverter`

**Store enums as text or as your own code, never as a position. Reordering the constants then can't corrupt old data.**

| Storage | When to use it | Drawback |
| --- | --- | --- |
| `@Enumerated(EnumType.STRING)` | Most cases, the table is readable with SQL | Renaming a constant needs a migration for old rows |
| Own code and a converter | Names may change, or the column holds codes from an older system such as `C`, `B` | You write the converter |

```java
public enum PaymentMethod {
    CARD("C"), BANK_TRANSFER("B"), E_WALLET("W");
    private final String code;
    PaymentMethod(String code) { this.code = code; }
    public String code() { return code; }
    private static final Map<String, PaymentMethod> BY_CODE = Arrays.stream(values())
        .collect(Collectors.toUnmodifiableMap(PaymentMethod::code, m -> m)); // duplicate code: fails at load
    public static PaymentMethod fromCode(String c) {
        PaymentMethod m = BY_CODE.get(c);
        if (m == null) throw new IllegalArgumentException("Unknown code: " + c);
        return m;
    }
}

@Converter(autoApply = true)
class PaymentMethodConverter implements AttributeConverter<PaymentMethod, String> {
    public String convertToDatabaseColumn(PaymentMethod m) { return m == null ? null : m.code(); }
    public PaymentMethod convertToEntityAttribute(String c) { return c == null ? null : PaymentMethod.fromCode(c); }
}
// fromCode("W") -> E_WALLET; fromCode("X") -> IllegalArgumentException
```

An unknown code should throw, never return `null`, so wrong data can't slip through unnoticed. Add a test that goes through all of `values()` and checks `fromCode(m.code()) == m`, which also covers constants added later.

If a table already stores `ORDINAL`, fix it in this order:

1. Move `PAID` to the end of the enum so the old data reads correctly again.
2. Check the orders written after the deploy separately, because their `1` and `2` follow the new order.
3. Add a text column, copy the data using the enum order at the time it was written, and only then change the code.

## Updating the CHECK constraint before deploying a new constant

**Run the migration that widens the CHECK constraint first, then deploy the code that writes the new value.**

An enum column often has a CHECK constraint listing the valid values, written by the team or generated by Hibernate with the table. Deploy the code first, and every `E_WALLET` order fails on INSERT until the migration runs.

Keep the constraint even though it adds a step, because it rejects a hand-typed UPDATE with a spelling mistake.

## Using `UNKNOWN` so old clients can read a new enum constant

**Whoever reads the response needs an `UNKNOWN` constant ready, because an unfamiliar value breaks the whole response in an old app.**

When the server starts returning `"paymentMethod": "E_WALLET"`, an old app using Jackson throws `InvalidFormatException`. Kotlin or TypeScript clients whose `when` or `switch` has no fallback branch run into something similar.

1. Mark `UNKNOWN` with `@JsonEnumDefaultValue`.
2. Turn on `READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE`, or it still fails. The flag is in `DeserializationFeature` in Jackson 2 and `EnumFeature` in Jackson 3, which Spring Boot 4 uses.
3. When a screen meets `UNKNOWN`, show "Other method".

Be strict with requests: answer an unknown value with 400 and the list of valid ones. Accept it as `UNKNOWN` and you store an order without knowing how it was paid.

## `EnumSet`, `EnumMap` and enum `hashCode()` inside the JVM

**Inside one JVM, use `EnumSet` and `EnumMap` for enum keys. Outside it, never rely on an enum's `hashCode()`.**

| Tool | What to know |
| --- | --- |
| `EnumSet` | One bit per constant, faster and smaller than `HashSet` |
| `EnumMap` | An array indexed by position, faster and smaller than `HashMap` |
| One-constant enum | The shortest singleton in plain Java. In Spring you already have beans |
| `hashCode()` | Changes with every JVM run, so two machines pick different partitions or shards. Use `name()` or your own code |

## Exercises

### Exercise 1: Fix a permission bitmask built on `ordinal()`

The AI stores user permissions in a `BIGINT` column: it writes with `mask |= 1L << p.ordinal()` and reads with `values()[bit]`. Find the bug, say which test would expose it, then fix it.

::::deep[Solution to Exercise 1]
This is still the bug of storing the position, because each bit number comes from `ordinal()`. Insert an `EXPORT` permission in the middle, and stored masks change meaning; someone with the right to delete is now read as someone who may export. And when old code reads a mask written by newer code, `values()[bit]` can throw `ArrayIndexOutOfBoundsException`.

The test: take a mask saved earlier as sample data, for example `DELETE` stored as `4`, and check that it always reads back as `DELETE`. When someone inserts a constant before it, the test fails.

The fix is a fixed bit number per constant, `READ(0), WRITE(1)`, a check for duplicate bits when the class loads, and a clear error on unknown bits. If you need to find users by permission in SQL, move this to a `role_permission` table, because `WHERE perms & 8 <> 0` can't use an ordinary index.
::::

### Exercise 2: Handle an old app that can't read `E_WALLET`

The server starts returning `E_WALLET` in `paymentMethod` at 10:00. From 10:02, the crash rate of Android app 3.4 climbs to 12%, and the log says `InvalidFormatException: Cannot deserialize value of type PaymentMethod from String "E_WALLET"`. What do you do in the first 15 minutes, and what do you change afterwards so it doesn't happen again?

::::deep[Solution to Exercise 2]
Waiting for people to update the app takes days, so the urgent part is on the server. Turn the new value off with a feature flag, or return a value old clients can read to those clients. There is no need to roll back the whole deploy.

Afterwards, add `UNKNOWN` and the flag for unknown values to the app, say in the API docs that this enum may gain values, and only turn a new value on when enough people run a version that can read it.
::::

## Useful phrases for interviews

- "I never persist the ordinal; I use `EnumType.STRING` or a converter with stable codes, so reordering constants can't corrupt data."
- "Adding an enum value is not automatically backward compatible; clients should be tolerant readers and map unknown values to `UNKNOWN`."
- "For enum keys I use `EnumMap` and `EnumSet`: an array and a bit vector, no hashing at all."
- "An enum singleton is thread-safe on initialization and survives reflection and serialization."
- "Schema migrations for a new enum value go out before the code that writes it."
- "Enum serialization only writes the name, so renaming a constant breaks previously stored data."
- "When I store a permission set as a bitmask, every constant gets a fixed bit, never its ordinal."
- "On requests I reject unknown values with a 400; on responses I make clients tolerant."
