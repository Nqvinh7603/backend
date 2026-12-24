---
title: "Why is 0.1 + 0.2 != 0.3, and why not use double for money? How do you use BigDecimal correctly?"
level: mid
access: pro
order: 290
subtopic: types-operators
tags: [bigdecimal, money, floating-point]
posts: [wrapper-bigdecimal-va-string, bien-va-kieu-du-lieu-java, hello-world-va-ba-loai-loi-java]
related: [java-integer-overflow, equals-hashcode-contract, java-wrapper-autoboxing-integer-cache]
quiz:
  question: "What does `new BigDecimal(\"2.0\").equals(new BigDecimal(\"2.00\"))` return?"
  options:
    - "`true`: `BigDecimal.equals` compares only the numeric value"
    - "`false`: `equals` compares scale too; compare values with `compareTo`"
    - "Throws `ArithmeticException` because the scales differ"
    - "Depends on the JVM's default `RoundingMode`"
  answer: 1
  why: "`BigDecimal.equals` treats `2.0` and `2.00` as different because their scale differs. Compare money values with `compareTo(...) == 0`."
  wrong:
    - "`equals` compares value and scale, so `2.0` (scale 1) differs from `2.00` (scale 2)."
    - "`equals` only compares and returns a `boolean`; it does no arithmetic, so nothing is thrown."
    - "The JVM has no default `RoundingMode`, and `equals` never rounds anything."
---

## Short answer

`double` is stored in binary, and **0.1 cannot be written exactly in binary**, so `0.1 + 0.2` gives `0.30000000000000004`. Money uses **`BigDecimal` built from a string**.

```mermaid
flowchart TD
  A["0.1 + 0.2 as double"] -->|"0.1 repeats forever in base 2"| B["0.30000000000000004"]
  M["Need to handle money"] --> D["BigDecimal from String"]
  M --> E["long in cents"]
  D -->|"divide with scale, RoundingMode"| F["Compare with compareTo"]
```

**3 points to say:**

1. Create it with `new BigDecimal("0.1")`, never from a `double`.
2. `divide` always takes a scale and a rounding mode.
3. Compare with **`compareTo`**: `equals` treats `2.0` and `2.00` as different.

## 1. Why is `0.1 + 0.2 != 0.3`?

Like writing 1/3 as a decimal: 0.333… never ends and must be cut, so it is slightly off. For a computer, 0.1 never ends either.

```java
0.1 + 0.2;          // 0.30000000000000004
0.1 + 0.2 == 0.3;   // false
```

The error is tiny, but over millions of transactions it is real money.

## 2. How do you use `BigDecimal` correctly?

```java
new BigDecimal(0.1);    // 0.1000000000000000055... (carries the error)
new BigDecimal("0.1");  // exactly 0.1
total.divide(BigDecimal.valueOf(3), 2, RoundingMode.HALF_UP); // OK
total.divide(BigDecimal.valueOf(3)); // ArithmeticException if the result never ends
```

`BigDecimal` is immutable: `total.add(x)` returns a new object, assign it back.

## 3. How do you compare and store it?

| Method | `2.0` vs `2.00` |
|---|---|
| `equals` | different (also compares digits after the point) |
| `compareTo` | equal (value only) |

Database columns use `DECIMAL`/`NUMERIC`, not `FLOAT`.

## Follow-up questions

- **Is there an alternative to `BigDecimal`?** Store a `long` in the smallest unit (cents).
- **A bill split three ways is off by one cent?** Give the remainder to the last share so the total matches.
- **Trap:** "`new BigDecimal(0.1)` is fine." Passing a `double` carries its error along.
