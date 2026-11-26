---
title: "What are the common Java operator traps: integer division, %, a++ vs ++a, && vs &, bitwise operators?"
level: junior
access: free
order: 50
tags: [operators, basics]
posts: [toan-tu-va-re-nhanh-java, hello-world-va-ba-loai-loi-java]
related: [java-type-casting-widening-narrowing, java-integer-overflow, java-race-condition]
---

## Short answer

Dividing two integers gives an integer, truncated toward zero: `7 / 2 == 3`, `-7 / 2 == -3`; to get `3.5` one operand must be floating point (`7 / 2.0`). The sign of `%` follows the dividend: `7 % -2 == 1`, `-7 % 2 == -1`. `a++` yields the value before incrementing, `++a` the value after. `&&` short-circuits, `&` always evaluates both sides.

## Deep dive

### Division and remainder

```java
System.out.println(7 / 2);          // 3
System.out.println(7 / 2.0);        // 3.5
System.out.println((double) 7 / 2); // 3.5
System.out.println((double) (7 / 2)); // 3.0: integer division first, then cast
System.out.println(-7 % 2);         // -1
System.out.println(Math.floorMod(-7, 2)); // 1: never negative for a positive divisor
```

Use `Math.floorMod` for buckets, shards or ring indexes (`hash % n` with a negative hash gives a negative index). Integer division by zero throws `ArithmeticException`, while `1.0 / 0` is `Infinity`.

### Increment/decrement

```java
int a = 5;
int x = a++;   // x = 5, a = 6
int y = ++a;   // y = 7, a = 7
a = a++;       // a stays 7: the old value overwrites the incremented one
```

### Logical and bitwise

- `obj != null && obj.isActive()` is safe thanks to short-circuiting; with `&` it throws `NullPointerException`.
- Bitwise: `5 & 3 = 1`, `5 | 3 = 7`, `5 ^ 3 = 6`, `5 << 2 = 20`, `5 >> 2 = 1`, `~5 = -6` (all 32 bits flip so the sign bit becomes 1; in two's complement `~x == -x - 1`).
- `>>` keeps the sign, `>>>` fills with zeros from the left, useful in hash code manipulation.

## Tips & follow-ups

- Follow-up: "What is wrong with `(a + b) / 2`?" → it can overflow; use `a + (b - a) / 2` or `(a + b) >>> 1`.
- Real uses of bits: permission flags; `HashMap` uses `(n - 1) & hash` instead of `%` because n is a power of two.
- In production code avoid `a++` buried in complex expressions: hard to read, easy to get wrong.
- **Common misconception:** "`%` is mathematical modulo." In Java it is remainder and can be negative.
