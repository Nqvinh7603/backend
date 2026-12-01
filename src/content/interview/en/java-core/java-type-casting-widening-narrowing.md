---
title: "What is the difference between implicit and explicit casting? Why does s = s + 1 fail but s += 1 compile?"
level: junior
access: free
order: 220
subtopic: types-operators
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
---

## Short answer

**Implicit casting** (widening) goes from a narrower to a wider type and the compiler does it; **explicit casting** (narrowing) needs `(int) x` and **can lose data**. `s = s + 1` fails because **`short` is promoted to `int`**, while **`s += 1` carries a hidden `(short)` cast**.

```mermaid
flowchart TD
  S["short s"] -->|"s + 1"| I["int result"]
  I -->|"assign back to short"| E["compile error"]
  S -->|"s += 1"| C["implicit (short)(s + 1)"]
  I -->|"automatic widening"| W["long, float, double"]
  W -->|"narrowing, explicit cast"| X["may lose data"]
```

**3 points to say:**

1. **Widening** (narrow → wide) is automatic; **narrowing** needs a cast and **can lose data**: `(byte) 130` → `-126`, `(int) 3.99` → `3`.
2. In expressions **`byte`/`short`/`char` are promoted to `int`**, so `s = s + 1` fails; the compound assignment **`s += 1` has a hidden cast**.
3. `int * int` is still `int` and **overflows before being assigned to `long`**; widening to `float`/`double` can still **lose precision** (above 2^24, 2^53).

## 1. Why does `s = s + 1` fail but `s += 1` compile?

```java
short s = 1;
s = s + 1;     // error: possible lossy conversion from int to short
s += 1;        // OK, same as s = (short)(s + 1)

char c = 'a';
int code = c + 1;   // 98 (char promoted to int)
c += 1;             // 'b'
```

## 2. What are the promotion rules in expressions?

**Binary numeric promotion**, checked in order:
1. If either side is `double` → both become `double`.
2. Otherwise, if either is `float` → `float`.
3. Otherwise, if either is `long` → `long`.
4. Otherwise → `int`.

That's why `int * int` stays `int` and can overflow before being assigned to a `long`.

## 3. How does narrowing lose data?

```java
byte b = (byte) 130;         // -126 (keeps only the low 8 bits)
int i = (int) 3.99;          // 3 (drops the fraction, no rounding)
long l = (long) 1e20;        // Long.MAX_VALUE (large double is clamped)
float f = 16_777_217;        // 1.6777216E7 (widening, yet precision is lost)
```

## 4. How many kinds of data loss are there?

| Loss | When | Example |
|---|---|---|
| Magnitude | narrowing integers: high bits cut, sign may flip | `(byte) 130` → `-126` |
| Fraction | floating point → integer | `(int) 3.99` → `3` |
| Precision | `int`/`long` → `float`/`double`, even though it's widening | values > 2^24 (float), > 2^53 (double) |

## Follow-up questions

- **How do you narrow safely?** `Math.toIntExact(longValue)` throws `ArithmeticException` instead of silently being wrong.
- **How do you round properly?** `Math.round`, not an `(int)` cast.
- **Is sending a `long` ID in JSON to JavaScript a problem?** It loses precision beyond 2^53; serialize it as a string.
- **Trap:** "Compound assignment is just shorthand." It adds a hidden cast, so it can hide overflow.
