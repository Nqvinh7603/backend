---
title: "What are the common Java operator traps: integer division, %, a++ vs ++a, && vs &, bitwise operators?"
level: junior
access: pro
order: 230
subtopic: types-operators
tier: extended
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
  wrong:
    - "Both are off: `%` takes the dividend's sign, so `x` is `-1`, and integer division truncates, so `y` is `3`."
    - "`y = 3` is right, but `%` takes the dividend's sign, so `-7 % 2` is `-1`; `1` is what `Math.floorMod` gives."
    - "`x = -1` is right, but `7 / 2` drops the fraction to give `3`; it does not round up to `4`."
---

## Short answer

**Dividing two integers gives an integer** (the fraction is cut). **`%` takes the sign of the dividend**. `a++` returns the **old** value, `++a` the **new** one.

| Expression | Result | Why |
|---|---|---|
| `7 / 2` | `3` | integer division, truncates toward 0 |
| `-7 % 2` | `-1` | `%` is remainder, follows the dividend's sign |
| `int x = a++;` (a = 5) | `x = 5`, `a = 6` | returns the old value, then increments |
| `obj != null & obj.isActive()` | NPE when `obj` is null | `&` does not short-circuit |

**3 points to say:**

1. `7 / 2` is `3`; for `3.5` write `7 / 2.0`.
2. `-7 % 2` is `-1`; for a non-negative result use `Math.floorMod`.
3. `&&` stops early, `&` always evaluates both sides.

## 1. Where does integer division bite?

The fraction is dropped, like sharing sweets you can't break.

```java
7 / 2;             // 3
(double) 7 / 2;    // 3.5
(double) (7 / 2);  // 3.0 (integer division first, cast after)
5 / 0;             // ArithmeticException
1.0 / 0;           // Infinity
```

## 2. Is `%` always positive?

No. In Java it is a remainder and can be negative, so bucket or shard indexes can go negative.

```java
-7 % 2;                // -1
Math.floorMod(-7, 2);  // 1
```

## 3. How do `&&` and `&` differ?

`&&` stops when the left side is false, `&` still runs the right side.

```java
obj != null && obj.isActive(); // safe
obj != null &  obj.isActive(); // NPE when obj is null
```

## Follow-up questions

- **What is wrong with `(a + b) / 2`?** It can overflow; use `a + (b - a) / 2`.
- **What does `a = a++` give?** `a` is unchanged, the old value is written back.
- **Trap:** "`%` is mathematical modulo." It is a remainder and can be negative.
