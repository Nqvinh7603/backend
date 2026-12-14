---
title: "Enums in production: EnumSet, EnumMap, singletons, databases and API evolution"
description: "What EnumSet and EnumMap are under the hood, the enum singleton, persisting enums with JPA (ORDINAL, STRING or stable codes), adding enum values to an API without breaking clients, enum serialization, plus a permissions exercise with EnumSet and bitmasks."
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
```mermaid
flowchart TD
  E["Enum"] --> DB{"How to store it?"}
  DB -->|"ORDINAL"| O["Insert a constant: old data wrong"]
  DB -->|"STRING"| S["Safe to reorder, tied to names"]
  DB -->|"Converter + code"| AC["Rename freely"]
  E --> API["API"] --> CL["Client: UNKNOWN + default"]
  API --> SV["Server: 400 for unknown values"]
```

- `EnumSet` is a bit vector, `EnumMap` an array indexed by `ordinal`: faster than `HashSet`, `HashMap`.
- A one-constant enum is the best singleton: thread-safe, safe against reflection and serialization.
- `EnumType.ORDINAL` stores the position; inserting a constant in the middle silently corrupts old data.
- **Adding** a constant to an API response can be a breaking change: Jackson throws on unknown values by default.
- Serialization writes only the constant's **name**; an enum's `hashCode()` changes between JVM runs.

**Read on if:** your enum is about to go into a database, into JSON, or to a client that doesn't deploy with you.
:::

::::sheet
### EnumSet and EnumMap
When elements or keys are enums, use `EnumSet`/`EnumMap`. They rely on `ordinal`: a **bit vector** (≤ 64 constants is a single `long`) and an **array**, faster than `HashSet`/`HashMap`.

```java
enum Permission { READ, WRITE, DELETE, ADMIN }
Set<Permission> editor =
    EnumSet.of(Permission.READ, Permission.WRITE);
Map<PaymentMethod, Long> totals =
    new EnumMap<>(PaymentMethod.class);
totals.merge(PaymentMethod.CARD, 100L, Long::sum);
// declaration order, no nulls allowed
```

### The enum singleton
A one-constant enum is the **singleton** Effective Java recommends, because the JVM handles three hard parts. In Spring, a singleton is a **bean**.

- Thread-safe initialization, no double-checked locking
- Reflection-proof: `Cannot reflectively create enum objects`
- Serialization-proof: always returns the existing instance
- Downsides: no separate laziness, hard to swap in tests

### Storing enums in the database
Once values leave the JVM, constant names and order become a **contract**. `ORDINAL` stores the position: insert `PAID` in the middle and old `SHIPPED` rows read as `PAID`, with no exception.

| Approach | Gain | Cost |
| --- | --- | --- |
| `ORDINAL` | Saves a few bytes | Reordering corrupts data |
| `STRING` | No code, readable in SQL | Renaming a constant needs a migration |
| `AttributeConverter` + code | Free renames, short codes | More code, codes must stay unique |

### Enums in an API
**Adding** a constant to a response can be a breaking change: Jackson throws `InvalidFormatException` by default. Clients read tolerantly, servers validate strictly.

```mermaid
flowchart TD
  A["Server adds a constant"] --> B{"How does an old client read it?"}
  B -->|"default"| C["InvalidFormatException, whole response fails"]
  B -->|"tolerant reader"| D["UNKNOWN + @JsonEnumDefaultValue"]
  E["Request with unknown value"] --> F["Server returns 400"]
```

### Enum serialization
Java serialization and Jackson write only the constant's **name** (`name()`), not its fields. Rename or remove a constant and old data can't be read back.

- Java: read back via `Enum.valueOf`, the same instance
- Jackson custom code: `@JsonValue` + `@JsonCreator`
- `hashCode()` changes between JVM runs
- Need a stable value: `name().hashCode()` or your own code

### Remember
- Never use `EnumType.ORDINAL`.
- The DB migration ships before code that writes a new constant.
- Let the DB guard valid values with a CHECK constraint.
- APIs: only add and deprecate, never rename or remove.
### Interview points
- Why is `EnumMap` faster than `HashMap`? → An array by `ordinal`, no hashing.
- `ORDINAL` or `STRING`? → `STRING` or a converter; `ORDINAL` breaks on reorder.
- Is adding a response constant breaking? → It can be: old clients throw `InvalidFormatException`.
### Common mistakes
- Inserting a constant mid-enum with `ORDINAL` storage: old data silently wrong.
- Silently mapping unknown request values to `UNKNOWN` instead of a 400.
- Using an enum's `hashCode()` for partitioning or sharding.
::::

## 1. The problem

The team inserts `PAID` between `PENDING` and `SHIPPED`. The column uses the default `@Enumerated` (`ORDINAL`), so **18,000 old `SHIPPED` orders** (stored as `1`) now read as `PAID`, with no exception at all. The same week, old mobile app versions crash when the server returns the new `"E_WALLET"`.

## 2. Key idea

Inside one JVM, enums are hard to misuse. Once they leave the JVM, **constant names and order become a contract** with old data and with clients. Changing them takes a migration or an API evolution process.

| Storage | Gain | Cost |
| --- | --- | --- |
| `ORDINAL` (default) | a few bytes | inserting or removing a constant corrupts data |
| `STRING` | no extra code, readable in SQL | renaming a constant needs a migration |
| `AttributeConverter` + own code | rename freely, short codes | more code, codes must be unique |

When adding a constant, the **DB migration ships before** the deploy that writes it. Hibernate 6 and Flyway schemas often carry a CHECK constraint listing the values; without the migration, INSERTs fail.

### 2.1 What happens when an API gains a constant?

A Jackson client with defaults throws `InvalidFormatException` on an unknown enum string, and the whole response fails. Exhaustive switches (Kotlin `when`, TypeScript unions) break too.

| Side | Use when | Don't use when |
| --- | --- | --- |
| Client: `UNKNOWN` + `@JsonEnumDefaultValue` | reading responses whose values may grow | reading incoming requests |
| Server: return 400 for unknown values | incoming requests | silently mapping to `UNKNOWN` |
| `EnumSet` / `EnumMap` | elements or keys are enums | you need thread safety or `null` |
| Enum singleton (`INSTANCE`) | utilities without dependencies | in Spring: use a singleton-scoped bean |

An enum's `hashCode()` is an identity hash: don't use it for partitioning or sharding; use `name()` or your own code.

## 3. In Java

A stable one-letter code keeps constant names apart from data.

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

Other languages: TypeScript and Go have no enums as strong as Java's; store strings and validate at the boundary.

## 4. Working with AI

**Hand to AI:** the converter, a test that walks `values()` and checks `fromCode(m.code()) == m`, the migration that updates the CHECK constraint.

**Check in AI-written code:**

- [ ] No bare `@Enumerated` or `EnumType.ORDINAL`; `ordinal()` is never persisted anywhere.
- [ ] A new constant has a DB migration merged before the code that writes it.
- [ ] Clients reading responses have `UNKNOWN` and enable `READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE`.
- [ ] Incoming requests with unknown values get a 400.
- [ ] The enum's `hashCode()` is not used for partitions or cache keys outside the JVM.

## 5. Exercises

### Exercise 1: Review a "compact and fast" bitmask

The AI stores user permissions in a `BIGINT` column: `mask |= 1L << p.ordinal()`, read back with `values()[bit]`. Find the bug, name a test that proves it, fix it.

::::deep[Solution to Exercise 1]
It's the `ORDINAL` trap in another form: inserting `EXPORT` in the middle of the enum changes the meaning of every stored mask. An unknown bit written by newer code makes `values()[bit]` throw `ArrayIndexOutOfBoundsException` or return the wrong permission.

Test: store a mask, insert a constant in the middle of the enum, read it back and compare the permission sets: they differ.

Fix: each constant declares a fixed `bit` (`READ(0), WRITE(1)`...), a `static` block checks for duplicate bits, and `fromMask` throws a clear error on unknown bits. If you need to filter users by permission in SQL, use a `role_permission` join table: `WHERE perms & 8 <> 0` can't use an index.
::::

### Exercise 2: Read an incident

The server adds `E_WALLET` to `paymentMethod` at 10:00. From 10:02 the crash rate of Android app 3.4 rises to 12%; log: `InvalidFormatException: Cannot deserialize value of type PaymentMethod from String "E_WALLET"`. Diagnose it, say what you do in the first 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 2]
- **Diagnosis:** adding a constant to a response is a breaking change for strict clients.
- **15 minutes:** turn off the new value with a feature flag (hide wallet orders or map them server-side); no need to roll back the whole deploy.
- **Root fix:** clients add `UNKNOWN` + `@JsonEnumDefaultValue`; the API docs say enums may gain values; the server enables new values only once enough clients have upgraded.
::::

## Summary

- `EnumSet` and `EnumMap` replace `HashSet` and `HashMap` when keys are enums.
- Never `ORDINAL`; use `STRING` or a converter with a stable code.
- The DB migration ships before the deploy that writes a new constant.
- A new constant in a response can crash clients; clients read leniently, unknown request values get 400.
- Serialization writes only the name; don't use an enum's `hashCode()` outside the JVM.

## Useful phrases for interviews

- "I **never persist the ordinal**; I use `EnumType.STRING` or a converter with **stable codes**, so reordering constants can't corrupt data."
- "Adding an enum value is **not automatically backward compatible**; clients should be **tolerant readers** and map unknown values to `UNKNOWN`."
- "For enum keys I use **`EnumMap` and `EnumSet`**: an array and a bit vector, no hashing at all."
- "An **enum singleton** is thread-safe on initialization and survives reflection and serialization."
- "Schema migrations for a new enum value **go out before the code** that writes it."
- "Enum serialization only writes the **name**, so renaming a constant breaks previously stored data."
- "When I store a permission set as a **bitmask**, every constant gets a **fixed bit**, never its ordinal."
- "On requests I **reject unknown values with a 400**; on responses I make clients tolerant."
