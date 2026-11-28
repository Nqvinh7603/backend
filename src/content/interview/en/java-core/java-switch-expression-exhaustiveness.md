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

A switch expression uses `case X ->`: **no fall-through**, **it returns a value**, several labels per case, and **the compiler requires every case to be covered**. With an enum or sealed type and **no `default`**, adding a new constant makes **every switch that doesn't handle it a compile error**. With a `default`, the new constant silently falls into the default branch.

## 1. Where does the classic switch bite?

```java
int fee;
switch (tier) {
    case GOLD: fee = 0; break;
    case SILVER: fee = 10;      // forgot break
    default: fee = 20;          // SILVER becomes 20 too
}
```

Forget `break` and execution falls through to the next case.

## 2. How does a switch expression fix it?

```java
int fee = switch (tier) {
    case GOLD -> 0;
    case SILVER, BRONZE -> 10;
    case NONE -> {
        log.info("no tier");
        yield 20;               // a multi-line block returns its value with yield
    }
};
```

| Criterion | Classic | Expression |
|---|---|---|
| Fall-through | Yes (forgotten `break`) | No |
| Returns a value | No | Yes |
| Several labels per case | stacked cases | `case A, B ->` |
| Exhaustiveness enforced | No | Yes |
| On `null` | `NullPointerException` | NPE, unless there is a `case null` (Java 21) |

## 3. What happens when you add a constant to the enum?

- **No `default`**: every switch expression that misses the new constant **fails to compile**, and the compiler points at exactly what to fix.
- **With `default`**: the new constant falls into the default branch and nobody notices.
- **An enum from another library** upgraded without recompiling your code: an unknown constant at runtime throws **`MatchException`** (Java 21; previously `IncompatibleClassChangeError`) instead of silently doing the wrong thing.

## 4. What did Java 21 add?

Pattern matching for switch:
- `case Card c when c.amount() > 1000 ->` (a pattern with a guard);
- `case null ->`;
- exhaustiveness checks over sealed interfaces.

## Summary

- `->` means no fall-through, a returned value, grouped labels.
- The compiler enforces exhaustiveness.
- Enum/sealed without `default`: a new constant is a compile error at the right spot.
- Multi-line blocks return their value with `yield`.

## Follow-up questions

- **When do you still keep a `default`?** Open values like `String`, `int`, or enums from external systems where you deliberately want a fallback (with a log/metric).
- **Does a switch statement with `->` enforce exhaustiveness?** Only with patterns or `case null`; not for plain enums.
- **Is `yield` a keyword?** A contextual keyword, meaningful only inside a switch expression block.
- **Trap:** "Always add a `default` to be safe." With enums/sealed types, `default` hides the error when a new case appears.
