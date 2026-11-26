---
title: "What is the difference between implicit and explicit casting? Why does s = s + 1 fail but s += 1 compile?"
level: junior
access: free
order: 40
tags: [types, casting]
posts: [bien-va-kieu-du-lieu-java, toan-tu-va-re-nhanh-java]
related: [java-primitive-types-and-default-values, java-integer-overflow, java-arithmetic-operators-pitfalls]
---

## Short answer

Implicit (widening) conversion goes from a narrower to a wider type such as `int` → `long` → `double`; the compiler does it because magnitude is preserved. Explicit (narrowing) conversion goes from wider to narrower, needs `(int) x`, and can lose data. In arithmetic, `byte`, `short` and `char` are always promoted to `int`, so `s + 1` is an `int` and cannot be assigned back to a `short`; `s += 1` contains a hidden `(short)` cast.

## Deep dive

```java
short s = 1;
// s = s + 1;        // error: possible lossy conversion from int to short
s += 1;              // OK, same as s = (short)(s + 1)

char c = 'a';
int code = c + 1;    // 98: char promoted to int
c += 1;              // 'b'

int big = 130;
byte b = (byte) big;           // -126: only the low 8 bits survive
int i = (int) 3.99;            // 3: truncates, does not round
long l = (long) 1e20;          // Long.MAX_VALUE: large double is clamped
float f = 16_777_217;          // 1.6777216E7: widening, yet precision is lost
```

Binary numeric promotion: if either operand is `double`, both become `double`; else `float`; else `long`; otherwise `int`. That is why `int * int` stays `int` and can overflow before being assigned to a `long`.

Two kinds of data loss to distinguish:
- Magnitude loss when narrowing integers: high bits are cut off, the sign may flip.
- Precision loss when `int`/`long` → `float`/`double`: even though it is widening, values above 2^24 (float) or 2^53 (double) are no longer exact.

## Tips & follow-ups

- For safe narrowing use `Math.toIntExact(longValue)`: it throws `ArithmeticException` instead of silently being wrong.
- To round properly use `Math.round`, not an `(int)` cast.
- Senior angle: a `long` ID sent as JSON to JavaScript loses precision past 2^53, so serialize it as a string.
- **Common misconception:** "Compound assignment is just shorthand." It includes a hidden cast, which can mask overflow.
