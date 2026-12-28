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

Past its limit an integer wraps around and gives a wrong number with no error. Cast to `long` before multiplying, or use `Math.multiplyExact`.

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

## 1. Why `int * int` overflows before reaching the `long`

100,000 × 100,000 should be 10 billion, and an `int` stops at about 2.1 billion. Java multiplies the two `int`s in 32 bits, drops what doesn't fit, and only then puts the rest into the `long`. By that point it no longer matters how wide the target is.

```java
int a = 100_000, b = 100_000;
long wrong = a * b;          // 1410065408
long right = (long) a * b;   // 10000000000
Integer.MAX_VALUE + 1;       // -2147483648
```

Notice that `wrong` is positive. Overflow doesn't always produce a negative number, so it is easy to miss when you skim a log.

## 2. Use `Math.multiplyExact` to throw on overflow

If you know the result fits in a `long`, casting one operand is enough. Where you would rather stop than carry on with a wrong number, as with money, call the `Exact` methods:

```java
Math.multiplyExact(a, b);         // throws ArithmeticException on overflow
Math.toIntExact(3_000_000_000L);  // throws instead of a wrong number
```

For time, `Duration.ofDays(30).toMillis()` already returns a `long`, so there is no need to multiply `days * 24 * 60 * 60 * 1000` yourself.

## 3. Three common overflow bugs in production

- Milliseconds kept in an `int`: they overflow after about 25 days.
- Binary search written as `(low + high) / 2`: on a very large array the sum overflows, so use `low + (high - low) / 2`.
- An auto-increment `INT` ID column: it runs out at 2.1 billion, so give log tables a `BIGINT` from the start.

## Follow-up questions

- **What about `double`?** It becomes `Infinity`. For exact values use `BigInteger` or `BigDecimal`.
- **What is `Math.abs(Integer.MIN_VALUE)`?** The same negative number, because `int` has no matching positive value.
- **Trap:** `(long) (a * b)` looks like a proper cast, but the multiplication in the brackets has already overflowed and the cast just carries the wrong number into a `long`.
