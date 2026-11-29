---
title: "How does integer overflow work in Java, and does it throw an exception? How do you prevent it?"
level: mid
access: pro
order: 280
subtopic: types-operators
tags: [overflow, numbers]
posts: [hello-world-va-ba-loai-loi-java, bien-va-kieu-du-lieu-java]
related: [java-type-casting-widening-narrowing, java-arithmetic-operators-pitfalls, bigdecimal-money-floating-point]
---

## Short answer

**No exception**: `int`/`long` overflow **silently wraps around** in two's complement (`Integer.MAX_VALUE + 1 == Integer.MIN_VALUE`). The classic trap: multiplying two `int`s and only then assigning to a `long`. Prevent it by choosing `long` from the start, **casting one operand to `long` before multiplying**, or using **`Math.addExact`/`multiplyExact`** to throw `ArithmeticException` on overflow.

## 1. What does overflow look like?

```java
int n = 1_000_000;
long wrong = n * (n + 1) / 2;          // -363189984 (int multiply overflows before assignment)
long right = (long) n * (n + 1) / 2;   // 500000500000
Integer.MAX_VALUE + 1;                 // -2147483648
```

## 2. Why does Java wrap around?

The CPU adds 32-bit binary numbers and **drops the carry bit** that overflows. Java picked these semantics to be fast and consistent on every platform. Unlike C, where signed overflow is undefined behavior.

## 3. How do you prevent it?

```java
Math.multiplyExact((long) n, n + 1L);   // throws if it exceeds long
Math.toIntExact(3_000_000_000L);        // ArithmeticException
Math.abs(Integer.MIN_VALUE);            // still -2147483648!
```

- **Choose `long`** for money in the smallest unit, counters, IDs.
- **Cast before multiplying**: `(long) a * b`, not `(long) (a * b)`.
- **`*Exact`** where overflow is a business error.
- **Time constants**: use `Duration`/`TimeUnit` instead of multiplying by hand.

## 4. Where does production code overflow?

- **Time**: `days * 24 * 60 * 60 * 1000` in `int` overflows around `days` = 25.
- **Money**: smallest units (VND, cents) times large quantities.
- **Binary search**: `(low + high) / 2`.
- **Negative hashes**: `Math.abs(hash) % n` is still negative for `MIN_VALUE`; use `Math.floorMod`.
- **Auto-increment `int` IDs** running out at 2.1 billion: long-lived log or event tables should use `BIGINT`/`long` from day one.

## Summary

- `int`/`long` overflow doesn't throw; it wraps.
- Assigning to `long` isn't enough; cast an operand before computing.
- `Math.*Exact` turns overflow into an exception.
- `Math.abs(Integer.MIN_VALUE)` is still negative.
- Long-lived IDs and counters use `long`/`BIGINT`.

## Follow-up questions

- **What about `double` overflow?** It doesn't wrap, it becomes `Infinity`; for exact large numbers use `BigInteger`/`BigDecimal`.
- **How do you monitor it?** Alert when a sequence passes 70% of its range; tell a real incident like IDs running out of `int` range or a counter going negative.
- **Trap:** "Assigning the result to a `long` is enough." The arithmetic still runs in `int` if both operands are `int`.
