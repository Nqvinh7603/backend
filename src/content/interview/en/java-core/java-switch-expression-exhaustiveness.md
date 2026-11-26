---
title: "How are switch expressions (Java 14+) better than the classic switch? What happens when you add a new enum constant?"
level: mid
access: free
order: 270
tags: [switch, enum, java-21]
posts: [toan-tu-va-re-nhanh-java, enum-va-nested-class]
related: [java-enum-basics, sealed-interface-vs-enum]
---

## Short answer

Switch expressions use `case X ->`, so there is no fall-through; they return a value, group several labels in one case, and the compiler requires every case to be covered. For enums or sealed types without a `default`, adding a new constant turns every switch that does not handle it into a compile error, so the compiler points to exactly what needs fixing. A `default` throws that benefit away: the new constant silently lands in the fallback branch.

## Deep dive

```java
// classic: a missing break falls through to the next case
int fee;
switch (tier) {
    case GOLD: fee = 0; break;
    case SILVER: fee = 10;          // forgot break
    default: fee = 20;              // SILVER ends up as 20
}

// expression: no fall-through, must be exhaustive
int fee = switch (tier) {
    case GOLD -> 0;
    case SILVER, BRONZE -> 10;
    case NONE -> {
        log.info("no tier");
        yield 20;                   // multi-line block returns a value with yield
    }
};
```

Exhaustiveness is checked at compile time. If the enum lives in another library that gets upgraded without recompiling your code, an unknown constant at runtime makes the switch expression throw `MatchException` (Java 21; previously `IncompatibleClassChangeError`) instead of silently doing the wrong thing.

Java 21 adds pattern matching for switch: `case Card c when c.amount() > 1000 ->`, `case null ->`, and exhaustiveness over sealed interfaces. A classic switch on `null` throws `NullPointerException`.

When to keep `default`: open value sets like `String` or `int`, or an enum from an external system where you deliberately want a fallback (with a log/metric so you know when it fires).

## Tips & follow-ups

- Senior angle: omit `default` on purpose so that "forgot to handle the new state" becomes a compile error; it uses the type system to block business bugs.
- Follow-up: "Must an arrow-form switch statement be exhaustive?" → only when it uses patterns or `null`; for a plain enum switch statement, no.
- `yield` is a contextual keyword used inside switch expression blocks.
- **Common misconception:** "Always add a `default` to be safe." With enums/sealed types, `default` hides the signal when a new case appears.
