---
title: "Enums in production: EnumSet, EnumMap, singletons, databases and API evolution"
description: "What EnumSet and EnumMap are under the hood, the enum singleton, persisting enums with JPA (ORDINAL, STRING or stable codes), adding enum values to an API without breaking clients, enum serialization, plus a permissions exercise with EnumSet and bitmasks."
date: 2026-11-17
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [enumset, enummap, enum-singleton, jpa-enumerated, api-evolution]
---

> **Enums and nested classes** series: [1. Enums are classes](/en/posts/enum-va-nested-class) · **2. Enums in production** · [3. Nested classes and lambdas](/en/posts/nested-class-va-lambda)

Inside one JVM, enums are almost impossible to misuse; trouble starts when enum values leave the JVM for a database, JSON or another client. This post covers `EnumSet`/`EnumMap`, the enum singleton, persisting enums with JPA and adding constants to an API without breaking clients. Read [part 1](/en/posts/enum-va-nested-class) first (enums as classes, `values`/`valueOf`/`ordinal`).

:::summary
- `EnumSet` is a bit vector, `EnumMap` an array indexed by `ordinal`: faster than `HashSet`/`HashMap`.
- A one-constant enum is the best singleton: thread-safe, reflection-proof, serialization-proof.
- Trap #1: `EnumType.ORDINAL` stores the position, so inserting a constant silently corrupts old rows.
- `STRING` ties constant names to the DB; an `AttributeConverter` with stable codes decouples them.
- **Adding** a constant to an API response can break clients: default Jackson throws `InvalidFormatException`.
- Clients are tolerant readers (`UNKNOWN` + `@JsonEnumDefaultValue`); servers still return 400 for unknown values.
- Serialization writes only the constant's **name**; an enum's `hashCode()` changes between JVM runs.

**Picture it:** enum names and order are house numbers; once the post office (DB, clients) has written down addresses, renumbering sends mail to the wrong door.
:::
**At a glance:**

```mermaid
flowchart TD
  E[Enum] --> DB{How to store?}
  DB -->|ORDINAL| O["Insert constant: data wrong"]
  DB -->|STRING| S["Reorder-safe, tied to name"]
  DB -->|AttributeConverter| AC["Stable code, more code"]
  E --> API[API]
  API --> CL["Client: UNKNOWN + @JsonEnumDefaultValue"]
  API --> SV["Server: 400 on unknown"]
  E --> COL["EnumSet / EnumMap: fast"]
  E --> SG["One constant: singleton"]
```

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

## 1. EnumSet and EnumMap

**Key idea:** when elements or keys are enums, use `EnumSet`/`EnumMap`; under the hood it's bit math and array access by `ordinal`.

```java
enum Permission { READ, WRITE, DELETE, ADMIN }

Set<Permission> editor = EnumSet.of(Permission.READ, Permission.WRITE);
Set<Permission> others = EnumSet.complementOf(EnumSet.copyOf(editor));   // [DELETE, ADMIN]
Set<Permission> upToWrite = EnumSet.range(Permission.READ, Permission.WRITE);

Map<PaymentMethod, Long> totals = new EnumMap<>(PaymentMethod.class);
totals.merge(PaymentMethod.CARD, 100L, Long::sum);
```

| | `EnumSet` | `EnumMap` |
| --- | --- | --- |
| Under the hood | a **bit vector**: each constant is one bit at its `ordinal` | an **array** indexed by `ordinal` |
| Operations | `contains`/`add`/`remove` are bit operations; `containsAll`/`retainAll` are ANDs/ORs on `long`s | no hashing, no collisions, no `Entry` object |
| Both | Iterate in **declaration order**; no `null`; not thread-safe | |

::::deep[RegularEnumSet, JumboEnumSet and limits]
- `EnumSet` is an abstract class; its factory methods (`of`, `noneOf`, `allOf`) pick an implementation by the number of constants. Up to 64 constants get a `RegularEnumSet`, the whole set in **one** `long`; larger enums get a `JumboEnumSet` backed by a `long[]`. Union or intersection is a single OR/AND.
- Adding `null` throws `NullPointerException`. For thread safety, wrap with `Collections.synchronizedMap` or use a `ConcurrentHashMap`.
- `EnumSet` fully replaces C-style "bit flags" (`int flags = READ | WRITE`): same performance, but typed and readable when printed.
::::

## 2. The enum singleton

**Key idea:** a one-constant enum is the singleton Effective Java recommends, because the JVM handles initialization, reflection and serialization.

```java
public enum IdGenerator {
    INSTANCE;

    private final AtomicLong sequence = new AtomicLong();

    public long next() { return sequence.incrementAndGet(); }
}

long id = IdGenerator.INSTANCE.next();
```

| Versus a hand-written singleton (`private static final` + `private` constructor) | Enum | Regular class |
| --- | --- | --- |
| Thread-safe initialization | The JVM initializes the class exactly once | Needs double-checked locking |
| Reflection | `Constructor.newInstance` throws `IllegalArgumentException: Cannot reflectively create enum objects` | `setAccessible(true)` gets a second instance |
| Serialization | Always returns **the** existing instance | Needs a hand-written `readResolve()` |

Downsides: no separate lazy init, can't extend another class, hard to replace in tests. In Spring, a singleton is a **singleton-scoped bean** (see [IoC and DI](/en/posts/ioc-va-dependency-injection)); the enum singleton fits dependency-free utilities.

## 3. Enums at system boundaries: database, APIs, serialization

**Key idea:** once enum values leave the JVM, names and order become a **contract** with old data and clients; changing them goes through a migration or an API evolution process.

### 3.1. JPA: `ORDINAL`, `STRING` or a stable code

**Key idea:** don't use `ORDINAL` (the `@Enumerated` default); use `STRING`, or an `AttributeConverter` with dedicated codes. This expands on the [ORM and JPA post](/en/posts/orm-va-jpa).

:::pitfall[`EnumType.ORDINAL` stores the declaration position, so reordering the enum corrupts existing data]{level=mid}
The column holds `0, 1, 2...`. Insert `PAID` between `PENDING` and `SHIPPED`, and every old `SHIPPED` row (stored as `1`) reads back as `PAID`, no exception. Removing a constant is worse: everything after it shifts; without a backup it can't be undone. Always use `@Enumerated(EnumType.STRING)` or a converter with dedicated codes.
:::

`STRING` ties constant names to the data: renaming `E_WALLET` to `WALLET` means a migration, plus every service reading the same table. To decouple, give the enum a **stable code** and use an `AttributeConverter` (a JPA class translating a Java value to a column value and back):

```java
public enum PaymentMethod {
    CARD("C"), BANK_TRANSFER("B"), E_WALLET("W");

    private final String code;
    PaymentMethod(String code) { this.code = code; }
    public String code() { return code; }

    private static final Map<String, PaymentMethod> BY_CODE =
        Arrays.stream(values()).collect(Collectors.toUnmodifiableMap(PaymentMethod::code, m -> m));

    public static PaymentMethod fromCode(String code) {
        PaymentMethod m = BY_CODE.get(code);
        if (m == null) throw new IllegalArgumentException("Unknown payment method code: " + code);
        return m;
    }
}

@Converter(autoApply = true)
public class PaymentMethodConverter implements AttributeConverter<PaymentMethod, String> {
    @Override
    public String convertToDatabaseColumn(PaymentMethod m) { return m == null ? null : m.code(); }

    @Override
    public PaymentMethod convertToEntityAttribute(String code) {
        return code == null ? null : PaymentMethod.fromCode(code);
    }
}
```

| Option | Gain | Cost |
| --- | --- | --- |
| `STRING` | No extra code, readable in SQL | A rename is a migration; wider column |
| Converter + dedicated codes | Names change freely, short codes, can match legacy codes | More code, codes must be unique, raw SQL readers need the code table |
| `ORDINAL` | A few bytes | Risk of corrupted data; almost never right |

When you add a constant, the **database migration ships before** the deployment that writes it; the DB guards valid values with a CHECK constraint.

::::deep[Hibernate 6 generates CHECK constraints, and the address component schema example]
Duplicate codes: `toUnmodifiableMap` fails at startup. JPQL comparing against constants still works with a converter.

When Hibernate 6 generates the schema, enum columns usually come with a CHECK constraint listing the allowed values (or a native `ENUM` type on MySQL). Adding a constant in Java without a migration that updates the constraint makes INSERTs fail. In production, manage the schema with Flyway/Liquibase, and that migration must ship **before** the deployment that uses the new constant.

An address component schema is an example of the database guarding its own values: `capture_method`, `verify_status` and `channel` are `text` columns storing constant names, and the first two have a `CHECK (... IN (...))`. An unknown value is rejected at insert time, even from an SQL script that never goes through the Java code. Adding an enum value then means a migration that updates the CHECK.
::::

### 3.2. Enums in APIs and how they evolve

**Key idea:** renaming or removing a constant is an obvious breaking change; **adding** one can break old clients too.

A Java client on default Jackson settings throws `InvalidFormatException` on an unknown enum string, so the whole response fails. Exhaustive switches (Kotlin `when`, a TypeScript union, Java generated from OpenAPI) break logic or throw.

| Side | What to do |
| --- | --- |
| Server | Document that the enum may gain values; only add and deprecate; emit a new value only after clients upgrade |
| Client (tolerant reader) | An `UNKNOWN` constant + `@JsonEnumDefaultValue`, enable `DeserializationFeature.READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE` |
| Incoming requests | **Reject** unknown values with a 400, don't quietly map to `UNKNOWN` |

Versioning: see [REST API design](/en/posts/thiet-ke-rest-api-spring-boot).

### 3.3. Enum serialization

**Key idea:** Java serialization and Jackson write only the constant's **name** (`name()`); renaming or removing a constant makes old data unreadable.

| | Writes | Note |
| --- | --- | --- |
| Java serialization | The name; reads back with `Enum.valueOf`, same instance | Fields are **not** written; a missing constant throws `InvalidObjectException` |
| Jackson | `name()`, not `toString()` (unless `WRITE_ENUMS_USING_TO_STRING`) | Custom code: `@JsonValue` + `@JsonCreator` |
| `hashCode()` | Identity hash, **differs between JVM runs** | Don't partition/shard on it; use `name().hashCode()` or a dedicated code |

::::deep[What Java serialization ignores in an enum]
- Enum fields are not serialized. If an enum (unwisely) has a mutable field, after deserialization you see the current value in the receiving JVM, not the value at write time.
- A `serialVersionUID` declared in an enum is ignored (it's always `0L`); custom `readObject`, `writeObject` and `readResolve` methods are ignored too.

:::til[Enum deserialization uses only the name; fields don't travel]{level=mid}
Java serialization writes an enum constant as its name and reads it back with `Enum.valueOf`, so you always get **the very instance** already in the JVM (`deserialized == Singleton.INSTANCE` is `true`). Fields aren't written: serialize while a field is 42, change it to 7, deserialize, and you see 7. That's why enum singletons survive serialization, and why a `serialVersionUID` or `readResolve` in an enum does nothing.
:::
::::
## Exercises

### 1. Payment methods with stable codes for the database and reports

**Task:** a payment-method enum must be stored in the database as a fixed one-character code (so renaming constants in code doesn't affect the data), fail clearly on an unknown code, and compute totals per method from a list of transactions.

::::deep[Solution 1: stable codes and totals with EnumMap]
The `PaymentMethod` enum and `PaymentMethodConverter` from section 3.1. Totals per method use an `EnumMap`:

```java
record Txn(PaymentMethod method, long amount) {}

static Map<PaymentMethod, Long> totals(List<Txn> txns) {
    return txns.stream().collect(Collectors.groupingBy(
            Txn::method,
            () -> new EnumMap<>(PaymentMethod.class),
            Collectors.summingLong(Txn::amount)));
}
// {CARD=150, BANK_TRANSFER=10}  (always in declaration order)
```

`toUnmodifiableMap` throws `IllegalStateException` while building `BY_CODE` if two constants share a code, so a declaration mistake shows up as soon as the enum loads. Add a unit test that iterates `values()` and asserts `fromCode(m.code()) == m` to lock in the contract.
::::

### 2. Permissions with `EnumSet`, stored as a bitmask

**Task:** a system has permissions (read, write, delete, export, admin) and roles, each role being a set of permissions. Write a check for whether a user (who may have several roles) has a given permission, and store their effective permission set in a `BIGINT` column so it can be read back.

::::deep[Solution 2: EnumSet, fixed bits and the limits of a bitmask]
```java
import java.util.*;

public class Perms {
    enum Permission {
        READ(0), WRITE(1), DELETE(2), EXPORT(3), ADMIN(4);

        private final int bit;                 // fixed bit position, never ordinal()
        Permission(int bit) { this.bit = bit; }

        private static final Map<Integer, Permission> BY_BIT = new HashMap<>();
        static {
            for (Permission p : values()) {
                if (BY_BIT.put(p.bit, p) != null) throw new IllegalStateException("duplicate bit " + p.bit);
            }
        }

        static long toMask(Set<Permission> perms) {
            long mask = 0;
            for (Permission p : perms) mask |= 1L << p.bit;
            return mask;
        }

        static EnumSet<Permission> fromMask(long mask) {
            EnumSet<Permission> result = EnumSet.noneOf(Permission.class);
            for (int bit = 0; bit < Long.SIZE; bit++) {
                if ((mask & (1L << bit)) == 0) continue;
                Permission p = BY_BIT.get(bit);
                if (p == null) throw new IllegalArgumentException("unknown permission bit " + bit);
                result.add(p);
            }
            return result;
        }
    }

    enum Role {
        VIEWER(EnumSet.of(Permission.READ)),
        EDITOR(EnumSet.of(Permission.READ, Permission.WRITE, Permission.EXPORT)),
        ADMIN(EnumSet.allOf(Permission.class));

        private final Set<Permission> permissions;
        Role(EnumSet<Permission> permissions) { this.permissions = Collections.unmodifiableSet(permissions); }
        Set<Permission> permissions() { return permissions; }
    }

    static boolean can(Set<Role> roles, Permission needed) {
        return roles.stream().anyMatch(r -> r.permissions().contains(needed));
    }

    public static void main(String[] args) {
        Set<Role> user = EnumSet.of(Role.VIEWER, Role.EDITOR);
        System.out.println(can(user, Permission.EXPORT));   // true
        System.out.println(can(user, Permission.DELETE));   // false

        EnumSet<Permission> effective = EnumSet.noneOf(Permission.class);
        user.forEach(r -> effective.addAll(r.permissions()));
        long mask = Permission.toMask(effective);
        System.out.println(effective + " -> " + mask);     // [READ, WRITE, EXPORT] -> 11
        System.out.println(Permission.fromMask(mask));      // [READ, WRITE, EXPORT]
        try {
            Permission.fromMask(1L << 9);
        } catch (IllegalArgumentException e) {
            System.out.println(e.getMessage());             // unknown permission bit 9
        }
    }
}
```

- Each role holds an `EnumSet` wrapped in `Collections.unmodifiableSet`, because enum constants are JVM-wide singletons; a mutable set there would be global mutable state.
- The bitmask uses an explicit `bit` field, **never** `ordinal()`. That's exactly the `EnumType.ORDINAL` trap: inserting a new permission in the middle of the enum would change the meaning of every stored mask.
- The `static` block rejects duplicate bits as soon as the enum loads; `fromMask` throws a clear error on an unknown bit (written by a newer version of the code) instead of silently dropping it.

The senior view: a bitmask is compact but hard to query in SQL (`WHERE perms & 8 <> 0` can't use an index), hard to read while debugging, and capped at 64 permissions with a `long`. To filter users by permission, use a `role_permission` join table. In Spring Security, permissions are usually `GrantedAuthority` strings; the enum is just where those strings come from.
::::


## Remember

- [ ] `EnumSet` = bit vector, `EnumMap` = array by `ordinal`; no `null`, not thread-safe.
- [ ] One-constant enum: singleton safe from reflection and serialization; in Spring, use a bean.
- [ ] Never `ORDINAL`; pick `STRING` or a converter with stable codes.
- [ ] DB migration and CHECK constraint ship before the deploy that writes a new constant.
- [ ] Adding a constant can break clients; clients read tolerantly, unknown request values get 400.
- [ ] Serialization writes only the name; never persist an enum's `hashCode()`.
## Useful phrases for interviews

- "I **never persist the ordinal**; I use `EnumType.STRING` or a converter with **stable codes**, so reordering constants can't corrupt data."
- "Adding an enum value is **not automatically backward compatible**; clients should be **tolerant readers** and map unknown values to `UNKNOWN`."
- "For enum keys I use **`EnumMap` and `EnumSet`**: an array and a bit vector, no hashing at all."
- "An **enum singleton** is thread-safe on initialization and survives reflection and serialization."
- "Schema migrations for a new enum value **go out before the code** that writes it."
- "Enum serialization only writes the **name**, so renaming a constant breaks previously stored data."
- "When I store a permission set as a **bitmask**, every constant gets a **fixed bit**, never its ordinal."
- "On requests I **reject unknown values with a 400**; on responses I make clients tolerant."
