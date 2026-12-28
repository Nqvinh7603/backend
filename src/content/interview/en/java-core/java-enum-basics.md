---
title: "Why use an enum instead of String constants? Does an enum have a constructor, and how do you parse one from input?"
level: junior
access: pro
order: 420
subtopic: classes-enums-records
tags: [enum, types]
posts: [enum-va-nested-class]
related: [sealed-interface-pattern-matching-switch, sealed-interface-vs-enum, java-double-equals-vs-equals, enum-persistence-db-api]
quiz:
  question: "An enum has the constant `ACTIVE`. A request sends `active` and the code calls `Status.valueOf(\"active\")`. What happens?"
  options:
    - "It returns `Status.ACTIVE` because `valueOf` ignores case"
    - "It returns `null` because no constant matches"
    - "It throws `IllegalArgumentException`: normalize the string first"
    - "It returns the enum's first constant as a default"
  answer: 2
  why: "`valueOf` matches the exact, case-sensitive name and throws otherwise. Normalize with `toUpperCase(Locale.ROOT)` or map by a `code`, and answer bad input with 400."
  wrong:
    - "`valueOf` matches the constant's name character for character, case included."
    - "`valueOf` never returns `null`; when no name matches it throws."
    - "Enums have no default constant; a fallback is something you write yourself."
---

## Short answer

An enum is a fixed set of values, such as order statuses, checked by the compiler. Each constant has exactly one object, so you compare with `==`.

```mermaid
flowchart TD
  A["Input: ' paid '"] -->|"trim, toUpperCase Locale.ROOT"| B["OrderStatus.valueOf"]
  B -->|"valid"| C["OrderStatus.PAID"]
  B -->|"IllegalArgumentException"| D["Return 400<br/>with valid values"]
```

**3 points to say:**

1. `valueOf` is case-sensitive and throws on a wrong name.
2. Bad user input returns 400, not 500.
3. Store the name or a code in the database, never `ordinal()`.

## 1. Enums catch wrong values at compile time

A typo like `order.setStatus("PIAD")` still compiles when the parameter is a `String`. The order sits in the database with a status no filter finds, until a customer asks about it. Make the parameter an `OrderStatus` and `OrderStatus.PIAD` turns red in the IDE at once.

Adding a status gets safer too. A `switch` expression that misses a constant and has no `default` won't compile.

## 2. Enum constructors and fields

An enum can have a constructor, and it is always `private`. Java calls it exactly once per constant when the class is initialized; you can't `new` another one.

```java
enum OrderStatus {
    PENDING("P"), PAID("D");
    private final String code;
    OrderStatus(String code) { this.code = code; }
}
```

So `PAID` always travels with its code `"D"`, and there is no separate lookup `Map` to maintain.

## 3. Parsing an enum from input with `valueOf`

```java
OrderStatus.valueOf("paid");   // IllegalArgumentException
OrderStatus.valueOf(input.trim().toUpperCase(Locale.ROOT)); // normalise first
```

`valueOf` compares character by character, so a lowercase `paid` from the client doesn't match `PAID`. Trim and uppercase it first. If it still doesn't match, catch the `IllegalArgumentException` and return 400 with the valid values; let it escape and it becomes a 500, as if your server had broken.

Saving to the database and returning it from an API are covered in [Storing enums in the DB and returning them via the API](https://steelreed.com/en/interview/jpa-hibernate/enum-persistence-db-api/).

## Follow-up questions

- **Why `Locale.ROOT`?** A machine with a Turkish locale turns `paid` into `PAİD`, with a dotted İ, and `valueOf` finds no match.
- **Can an enum be a singleton?** Yes, a single constant does it, safe across threads, reflection and serialization.
- **Trap:** `ordinal()` is only a position. Store it, let someone insert `CANCELLED` before `PAID`, and every paid order in the database becomes a cancelled one.
