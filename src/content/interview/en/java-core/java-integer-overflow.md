---
title: "How does integer overflow work in Java, and does it throw an exception? How do you prevent it?"
level: mid
access: pro
order: 200
tags: [overflow, numbers]
posts: [hello-world-va-ba-loai-loi-java, bien-va-kieu-du-lieu-java]
related: [java-type-casting-widening-narrowing, java-arithmetic-operators-pitfalls, bigdecimal-money-floating-point]
---

## Short answer

No exception: `int`/`long` arithmetic silently wraps around in two's complement (`Integer.MAX_VALUE + 1 == Integer.MIN_VALUE`). The classic trap is `1_000_000 * (1_000_000 + 1) / 2` turning negative, because the multiplication happens in `int` before the result is used. Prevent it by choosing `long` up front, casting one operand to `long` before multiplying, or using `Math.addExact`/`multiplyExact`, which throw `ArithmeticException` on overflow.

## Deep dive

```java
int n = 1_000_000;
long wrong = n * (n + 1) / 2;          // -363189984: int multiply overflows before assignment
long right = (long) n * (n + 1) / 2;   // 500000500000
long safe = Math.multiplyExact((long) n, n + 1L) / 2; // throws if it exceeds long

Math.abs(Integer.MIN_VALUE);           // still -2147483648!
Math.toIntExact(3_000_000_000L);       // ArithmeticException
```

Why it wraps: the CPU adds 32-bit binary numbers and drops the carry; Java defines this behavior so it is fast and identical on every platform (unlike C, where signed overflow is undefined behavior).

Common overflow spots in production:
- Time math: `days * 24 * 60 * 60 * 1000` with `int` overflows at about 25 days.
- Money in minor units (VND, cents) multiplied by large quantities.
- The midpoint in binary search `(low + high) / 2`.
- A negative `hashCode()` makes `Math.abs(hash) % n` still negative for `MIN_VALUE`; use `Math.floorMod`.
- Auto-increment `int` IDs running out at 2.1 billion: long-lived log or event tables should use `BIGINT`/`long` from day one.

## Tips & follow-ups

- `float`/`double` do not wrap; they become `Infinity`. For huge exact numbers use `BigInteger`/`BigDecimal`.
- Senior angle: mention a real incident such as an `int` ID range running out or a counter going negative, and how to monitor it (alert when a sequence passes 70% of its range).
- For time constants use `Duration`/`TimeUnit` instead of manual multiplication.
- **Common misconception:** "Assigning the result to a `long` is enough." The calculation still runs in `int` if both operands are `int`.
