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

The order status enum has `PENDING, SHIPPED`. The team needs `PAID` and, to follow the business flow, puts it in the middle. Tests are green and the deploy shows no errors. The next day accounting asks why 18,000 orders shipped last month now say "paid".

There is no exception in the log. The status column was declared with a bare `@Enumerated`, and the JPA default is `ORDINAL`, which stores the position of the constant in the enum. `SHIPPED` used to be second, so it was stored as `1`. Position `1` is now `PAID`.

## Storing enums with `EnumType.STRING` or an `AttributeConverter`

Change it to `@Enumerated(EnumType.STRING)` and the column holds the word `SHIPPED`. You can reorder the enum freely, and anyone opening the table with SQL can read it. I use this in most cases. The drawback is that the name is tied to the data: rename `SHIPPED` to `DELIVERED` in the code and you need a migration for the old rows.

If the names may change, or the column already holds codes from an older system such as `C` and `B`, give each constant its own code and let a converter translate:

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

An unknown code should throw, never return `null`. The bug at the start was hard to notice for the same reason: data was read wrongly with no exception. Add one test that goes through all of `values()` and checks `fromCode(m.code()) == m`, so constants added later are covered too.

If a table already stores `ORDINAL`, add a text column, copy the data using the enum order at the time it was written, and only then change the code. For those 18,000 orders, the first thing to do is move `PAID` to the end of the enum so the old data reads correctly again. Check the orders written after the deploy separately, because their `1` and `2` follow the new order.

## Updating the CHECK constraint before deploying a new constant

With text in the column, adding `E_WALLET` looks like one line of Java. But a column like this often has a CHECK constraint listing the valid values, written by the team or generated by Hibernate when it created the table. Deploy the code first and the migration later, and every wallet order in between fails on INSERT. Let the migration that widens the constraint run first, then the code that writes the new value.

I still keep the constraint, even though it adds a step. With it in place, the database rejects a hand-typed UPDATE with a spelling mistake.

## Using `UNKNOWN` so old clients can read a new enum constant

The team can fix its own database, but the app on a customer's phone changes only when they update it. The server starts returning `"paymentMethod": "E_WALLET"`, and an old app that parses JSON with Jackson throws `InvalidFormatException`, which breaks the whole response along with that field. Clients in Kotlin or TypeScript whose `when` or `switch` has no fallback branch run into something similar.

So whoever reads the response should already have an `UNKNOWN` constant marked with `@JsonEnumDefaultValue`, and turn on `READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE`. With the annotation alone and the flag forgotten, it fails just as before. In Jackson 2 the flag is in `DeserializationFeature`; in Jackson 3, which Spring Boot 4 uses, it moved to `EnumFeature`. When a screen meets `UNKNOWN`, showing "Other method" is enough.

The other direction should be strict. If a client sends a method the server doesn't know, return 400 with the list of valid values. If you accept it as `UNKNOWN` without an error, you are storing an order without knowing how it was paid.

## `EnumSet`, `EnumMap` and enum `hashCode()` inside the JVM

As long as an enum is used only inside one JVM, the order of its constants is useful. `EnumSet` keeps each constant as one bit and `EnumMap` is an array indexed by position, so both are faster and smaller than `HashSet` and `HashMap`. Use them whenever the key is an enum. If you need a singleton in plain Java, an enum with exactly one constant is also the shortest way; in Spring you already have beans.

An enum's `hashCode()`, however, must not be used outside the JVM. It changes from one JVM run to the next, so if you use it to pick a partition or shard, two machines get two answers. Compute it from `name()` or your own code.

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
