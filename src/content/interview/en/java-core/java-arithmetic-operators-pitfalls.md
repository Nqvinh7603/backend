---
title: "What are the common Java operator traps: integer division, %, a++ vs ++a, && vs &, bitwise operators?"
level: junior
access: free
order: 230
subtopic: types-operators
tags: [operators, basics]
posts: [toan-tu-va-re-nhanh-java, hello-world-va-ba-loai-loi-java]
related: [java-type-casting-widening-narrowing, java-integer-overflow, java-race-condition]
quiz:
  question: "What do `int x = -7 % 2; int y = 7 / 2;` give?"
  options:
    - "`x = 1`, `y = 4`"
    - "`x = 1`, `y = 3`"
    - "`x = -1`, `y = 3`"
    - "`x = -1`, `y = 4`"
  answer: 2
  why: "Integer division truncates toward zero, so `7 / 2` is `3`, not rounded up. `%` is a remainder that takes the dividend's sign, so `-7 % 2` is `-1`; use `Math.floorMod` for a non-negative result."
---

## Short answer

**Dividing two integers gives an integer**, truncated toward zero; **the sign of `%` follows the dividend**; `a++` returns the value **before** the increment, `++a` the value **after**; `&&` **short-circuits**, `&` always evaluates both sides.

| Expression | Result | Why |
|---|---|---|
| `7 / 2` | `3` | integer division, truncates toward 0 |
| `-7 % 2` | `-1` | `%` is remainder, follows the dividend's sign |
| `int x = a++;` (a = 5) | `x = 5`, `a = 6` | returns the old value, then increments |
| `obj != null & obj.isActive()` | NPE when `obj` is null | `&` does not short-circuit |

**3 points to say:**

1. **Integer division truncates toward 0**; for a real result one side must be floating point (`7 / 2.0`). Integer division by 0 throws `ArithmeticException`.
2. **`%` is a remainder and can be negative**; for buckets and shards use **`Math.floorMod`**.
3. **`&&`/`||` short-circuit**, `&`/`|` evaluate both sides; `a++` returns the old value, `++a` the new one.

## 1. Where does integer division bite?

```java
7 / 2;               // 3
-7 / 2;              // -3 (truncated toward zero)
7 / 2.0;             // 3.5
(double) 7 / 2;      // 3.5
(double) (7 / 2);    // 3.0 (integer division first, cast after)
```

- **Integer division by 0**: throws `ArithmeticException`.
- **Floating-point division by 0**: `1.0 / 0` gives `Infinity`, no exception.

## 2. Is `%` the mathematical mod?

No. In Java it is the **remainder**, which can be negative.

```java
7 % -2;                  // 1
-7 % 2;                  // -1
Math.floorMod(-7, 2);    // 1 (never negative when the divisor is positive)
```

For buckets, shards or circular indexes use `Math.floorMod`: `hash % n` with a negative hash gives a negative index.

## 3. How do `a++` and `++a` differ?

```java
int a = 5;
int x = a++;   // x = 5, a = 6
int y = ++a;   // y = 7, a = 7
a = a++;       // a stays 7 (the old value overwrites the incremented one)
```

Production code avoids `a++` buried in complex expressions: hard to read, easy to get wrong.

## 4. `&&` vs `&`, and bitwise operators?

```java
obj != null && obj.isActive();   // safe thanks to short-circuiting
obj != null &  obj.isActive();   // NullPointerException when obj is null
```

| Operator | Example | Result |
|---|---|---|
| `&` `\|` `^` | `5 & 3`, `5 \| 3`, `5 ^ 3` | `1`, `7`, `6` |
| `<<` `>>` | `5 << 2`, `5 >> 2` | `20`, `1` |
| `~` | `~5` | `-6` (in two's complement, `~x == -x - 1`) |
| `>>>` | shift right filling zeros | common when processing hashes |

`>>` keeps the sign bit, `>>>` fills zeros from the left.

## Follow-up questions

- **What's wrong with `(a + b) / 2`?** It can overflow; use `a + (b - a) / 2` or `(a + b) >>> 1`.
- **Where are bit operators used in practice?** Permission flags; `HashMap` uses `(n - 1) & hash` instead of `%` because `n` is a power of 2.
- **Why is `~5` equal to `-6`?** All 32 bits flip, so the sign bit becomes 1.
- **Trap:** "`%` is the mathematical mod." It is a remainder and can be negative.
