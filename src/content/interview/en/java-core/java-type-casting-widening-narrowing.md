---
title: "What is the difference between implicit and explicit casting? Why does s = s + 1 fail but s += 1 compile?"
level: junior
access: free
order: 220
subtopic: types-operators
tags: [types, casting]
posts: [bien-va-kieu-du-lieu-java, toan-tu-va-re-nhanh-java]
related: [java-primitive-types-and-default-values, java-integer-overflow, java-arithmetic-operators-pitfalls]
---

## Short answer

**Implicit casting** (widening) goes from a narrower to a wider type (`int` → `long` → `double`) and the compiler does it for you. **Explicit casting** (narrowing) goes from wider to narrower, needs `(int) x`, and **can lose data**. In expressions **`byte`, `short` and `char` are always promoted to `int`**, so `s + 1` is an `int`; while **`s += 1` hides a `(short)` cast**.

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

## Summary

- Widening is automatic; narrowing needs a cast and may lose data.
- `byte`/`short`/`char` become `int` in expressions.
- Compound assignment (`+=`) has a hidden cast.
- Widening to floating point can still lose precision.

## Follow-up questions

- **How do you narrow safely?** `Math.toIntExact(longValue)` throws `ArithmeticException` instead of silently being wrong.
- **How do you round properly?** `Math.round`, not an `(int)` cast.
- **Is sending a `long` ID in JSON to JavaScript a problem?** It loses precision beyond 2^53; serialize it as a string.
- **Trap:** "Compound assignment is just shorthand." It adds a hidden cast, so it can hide overflow.
