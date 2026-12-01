---
title: "How does integer overflow work in Java, and does it throw an exception? How do you prevent it?"
level: mid
access: pro
order: 280
subtopic: types-operators
tags: [overflow, numbers]
posts: [hello-world-va-ba-loai-loi-java, bien-va-kieu-du-lieu-java]
related: [java-type-casting-widening-narrowing, java-arithmetic-operators-pitfalls, bigdecimal-money-floating-point]
quiz:
  question: "`int a = 100_000, b = 100_000; long r = a * b;` What is `r`?"
  options:
    - "`10000000000`, because the result is assigned to a `long`"
    - "It throws `ArithmeticException` because the multiply overflows"
    - "`1410065408`: `a * b` is an `int` that overflows before widening"
    - "A compile error because data may be lost"
  answer: 2
  why: "`int * int` overflows and wraps before the assignment, with no exception. Cast before multiplying, `(long) a * b`, or use `Math.multiplyExact` when overflow is a bug."
---

## Short answer

**No exception**: an overflowing `int`/`long` **silently wraps around** in two's complement. The classic trap is multiplying two `int`s and only then assigning to a `long`; prevent it by **casting to `long` before multiplying** or with **`Math.multiplyExact`**.

```mermaid
flowchart TD
  A["n * (n + 1) / 2 as int"] -->|"exceeds Integer.MAX_VALUE"| B["Wraps to negative"]
  B -->|"assigned to long"| C["Still wrong: -363189984"]
  D["(long) n * (n + 1) / 2"] --> E["Correct: 500000500000"]
  F["Math.multiplyExact"] -->|"on overflow"| G["ArithmeticException"]
```

**3 points to say:**

1. `int`/`long` overflow **throws nothing**, it just **wraps**: `Integer.MAX_VALUE + 1 == Integer.MIN_VALUE`.
2. Assigning to `long` is not enough: **cast an operand before multiplying** `(long) a * b`; where overflow is a business error use **`Math.*Exact`**.
3. Typical spots: **millisecond durations, money, `(low + high) / 2`, auto-increment IDs**; `Math.abs(Integer.MIN_VALUE)` is still negative, long-lived IDs use `long`/`BIGINT`.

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

## Follow-up questions

- **What about `double` overflow?** It doesn't wrap, it becomes `Infinity`; for exact large numbers use `BigInteger`/`BigDecimal`.
- **How do you monitor it?** Alert when a sequence passes 70% of its range; tell a real incident like IDs running out of `int` range or a counter going negative.
- **Trap:** "Assigning the result to a `long` is enough." The arithmetic still runs in `int` if both operands are `int`.
