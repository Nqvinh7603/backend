---
title: "What is the difference between implicit and explicit casting? Why does s = s + 1 fail but s += 1 compile?"
level: junior
access: pro
order: 220
subtopic: types-operators
tier: extended
tags: [types, casting]
posts: [bien-va-kieu-du-lieu-java, toan-tu-va-re-nhanh-java]
related: [java-primitive-types-and-default-values, java-integer-overflow, java-arithmetic-operators-pitfalls]
quiz:
  question: "`short s = 1;` then `s = s + 1;` and `s += 1;`. Which line compiles?"
  options:
    - "Both, because `1` fits in a `short`"
    - "Neither, because an `int` cannot be added to a `short`"
    - "Only `s += 1`, because `+=` has a built-in `(short)` cast"
    - "Only `s = s + 1`; `s += 1` reports possible data loss"
  answer: 2
  why: "In expressions, `byte`/`short`/`char` are promoted to `int`, so assigning the `int` back to `short` needs an explicit cast. Compound assignment such as `+=` inserts the narrowing cast itself."
  wrong:
    - "`s + 1` has type `int` because `short` is promoted; assigning an `int` to a `short` without a cast does not compile."
    - "The addition is fine and gives an `int`. Only `s = s + 1` fails at the assignment; `s += 1` casts back to `short`."
    - "It is the reverse: `s = s + 1` reports the lossy `int` to `short` assignment, while `s += 1` casts implicitly."
---

## Short answer

Converting from a smaller to a bigger type (**widening**) is automatic; bigger to smaller (**narrowing**) needs a cast `(int) x` and **can lose data**.

```mermaid
flowchart TD
  S["short s"] -->|"s + 1"| I["int result"]
  I -->|"assign back to short"| E["compile error"]
  S -->|"s += 1"| C["implicit (short)(s + 1)"]
  I -->|"automatic widening"| W["long, float, double"]
  W -->|"narrowing, explicit cast"| X["may lose data"]
```

**3 points to say:**

1. `(byte) 130` gives `-126`, `(int) 3.99` gives `3`.
2. `short + 1` becomes `int`, so `s = s + 1` fails.
3. `s += 1` casts implicitly, so it compiles.

## 1. Why does `s = s + 1` fail but `s += 1` work?

In arithmetic, `byte`, `short` and `char` are always promoted to `int`, like pouring a small cup into a big jug that won't pour back by itself.

```java
short s = 1;
s = s + 1;   // error: int is not assigned back to short
s += 1;      // OK, like s = (short)(s + 1)
```

## 2. How does narrowing lose data?

The value is cut, not rounded, and nothing warns you.

```java
byte b = (byte) 130;   // -126 (keeps only the low 8 bits)
int i = (int) 3.99;    // 3 (fraction dropped)
long r = 100_000 * 100_000; // still overflows: int multiply before assign
```

## 3. How do you convert safely?

- Round properly: `Math.round(x)`, not `(int) x`.
- Fail when out of range: `Math.toIntExact(longValue)`.
- Multiply large numbers: cast first, `(long) a * b`.

## Follow-up questions

- **Does `int` to `double` lose anything?** Not for `int`; a very large `long` to `double` can lose precision.
- **What is `char` plus a number?** An `int`: `'a' + 1` is `98`.
- **Trap:** "`+=` is just shorthand." It hides a cast, so it can hide an overflow.
