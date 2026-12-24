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

An enum is a **fixed set of values** (like order statuses) checked by the compiler. Each constant has **exactly one object**, so you compare with `==`.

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

## 1. Why is an enum better than `String` constants?

Like picking from a dropdown instead of typing: you can't misspell it.

- A method taking `OrderStatus` can't receive a wrong string.
- A `switch` expression that misses a constant is a compile error.
- Each constant can carry its own data and methods.

## 2. Does an enum have a constructor?

Yes, but it is always `private`: Java creates each constant exactly once.

```java
enum OrderStatus {
    PENDING("P"), PAID("D");
    private final String code;
    OrderStatus(String code) { this.code = code; }
}
```

## 3. How do you read an enum from input?

```java
OrderStatus.valueOf("paid");   // IllegalArgumentException
OrderStatus.valueOf(input.trim().toUpperCase(Locale.ROOT)); // normalise first
```

For storing enums in the database and returning them from an API, see [Storing enums in the DB and returning them via the API](https://steelreed.com/en/interview/jpa-hibernate/enum-persistence-db-api/).

## Follow-up questions

- **Why `Locale.ROOT`?** On a Turkish-locale machine `i` becomes `İ` and `valueOf` fails.
- **Can an enum be a singleton?** Yes, it is the safest way to write one.
- **Trap:** "Store `ordinal()`, it's compact." Insert a constant in the middle and old data changes meaning.
