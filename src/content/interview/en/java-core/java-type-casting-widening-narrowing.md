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

Going from a smaller type to a bigger one (widening) happens automatically. Going from bigger to smaller (narrowing) needs a cast such as `(int) x` and can lose data.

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

## 1. `short + int` is an `int`, so `s = s + 1` won't compile

`javac` reports `possible lossy conversion from int to short` on the assignment. In arithmetic, `byte`, `short` and `char` are always promoted to `int` first, so `s + 1` has type `int` even though the value is only 2.

```java
short s = 1;
s = s + 1;   // error: int is not assigned back to short
s += 1;      // OK, like s = (short)(s + 1)
```

Compound assignments such as `+=`, `-=` and `*=` come with a cast back to the type of the variable on the left.

## 2. Narrowing cuts bits and fractions without an error

The low 8 bits of the `int` 130 are `1000 0010`. A `byte` keeps only those 8 bits and reads the first one as the minus sign, which gives 130 − 256 = −126.

```java
byte b = (byte) 130;   // -126 (keeps only the low 8 bits)
int i = (int) 3.99;    // 3 (fraction dropped)
long r = 100_000 * 100_000; // still overflows: int multiply before assign
```

The last line has no cast and is still wrong: both sides are `int`, so the result overflows first and is converted to `long` afterwards.

## 3. `Math.toIntExact` and `Math.round` instead of a bare cast

- `long` to `int` with an error when it doesn't fit: `Math.toIntExact(x)` throws `ArithmeticException`.
- Rounding a decimal: `Math.round(3.99)` gives `4`.
- Multiplying large numbers: cast one side before multiplying, `(long) a * b`.

## Follow-up questions

- **Does widening ever lose data?** It can lose precision from `int` to `float`, or from `long` to `float` or `double`. `int` to `double` is always exact.
- **What is `char` plus a number?** An `int`: `'a' + 1` is `98`.
- **Trap:** `+=` hides a cast, so it can hide an overflow. A `short` at 32767 becomes −32768 after `+= 1`, with no warning.
