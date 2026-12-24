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
  wrong:
    - "The target type does not change the arithmetic: `int * int` is an `int` that overflows before widening to `long`."
    - "Integer arithmetic wraps around silently on overflow; to get an exception you need `Math.multiplyExact`."
    - "Assigning an `int` to a `long` is widening and always legal; the compiler cannot see the overflow."
---

## Short answer

An integer that goes past its limit **throws nothing**; it **wraps around** to a negative number, like a clock going from 12 back to 1. Prevent it by **casting to `long` before multiplying** or with **`Math.multiplyExact`**.

```mermaid
flowchart TD
  A["n * (n + 1) / 2 as int"] -->|"exceeds Integer.MAX_VALUE"| B["Wraps to negative"]
  B -->|"assigned to long"| C["Still wrong: -363189984"]
  D["(long) n * (n + 1) / 2"] --> E["Correct: 500000500000"]
  F["Math.multiplyExact"] -->|"on overflow"| G["ArithmeticException"]
```

**3 points to say:**

1. `Integer.MAX_VALUE + 1` gives the smallest negative value.
2. Write `(long) a * b`, not `(long) (a * b)`.
3. Money, millisecond times and long-lived IDs use `long`.

## 1. What does overflow look like?

The multiplication runs on `int` and overflows first; assigning to `long` afterwards is still wrong.

```java
int a = 100_000, b = 100_000;
long wrong = a * b;          // 1410065408
long right = (long) a * b;   // 10000000000
Integer.MAX_VALUE + 1;       // -2147483648
```

## 2. How do you prevent it?

```java
Math.multiplyExact(a, b);         // throws ArithmeticException on overflow
Math.toIntExact(3_000_000_000L);  // throws instead of a wrong number
```

- Use `long` for money (smallest unit), counters, IDs.
- For time, use `Duration` instead of multiplying `days * 24 * 60 * 60 * 1000` yourself.

## 3. Where does it happen in production?

- Milliseconds in an `int`: overflows at about 25 days.
- Binary search: `(low + high) / 2`.
- An `int` auto-increment ID running out at 2.1 billion: log tables should use `BIGINT` from the start.

## Follow-up questions

- **What about `double`?** It becomes `Infinity`; for exact values use `BigInteger`, `BigDecimal`.
- **What is `Math.abs(Integer.MIN_VALUE)`?** Still negative, there is no matching positive value.
- **Trap:** "Assigning the result to `long` is enough." The arithmetic still runs on `int` when both operands are `int`.
