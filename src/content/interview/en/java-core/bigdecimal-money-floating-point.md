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

`double` is stored in binary, and 0.1 can't be written exactly in binary. For money, use `BigDecimal` built from a string.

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
3. Compare with `compareTo`: `equals` treats `2.0` and `2.00` as different.

## 1. Rounding error when adding 0.1 as `double`

Add 0.1 ten times as a `double` and you get `0.9999999999999999`. In base 2, 0.1 repeats forever, so the machine has to cut it off and the stored number is slightly wrong from the start.

```java
0.1 + 0.2;          // 0.30000000000000004
0.1 + 0.2 == 0.3;   // false
```

Even an error this small costs money once you round. `1.005 * 100` gives `100.49999999999999`, so `Math.round` returns 100 when 100.5 should round to 101.

## 2. Dividing `BigDecimal` needs a scale and `RoundingMode`

Splitting 100,000 dong three ways never comes out even, so you have to say how many digits to keep and how to round. Leave that out and `BigDecimal` throws rather than guess.

```java
new BigDecimal(0.1);    // 0.1000000000000000055... (carries the error)
new BigDecimal("0.1");  // exactly 0.1
total.divide(BigDecimal.valueOf(3), 2, RoundingMode.HALF_UP); // OK
total.divide(BigDecimal.valueOf(3)); // ArithmeticException if the result never ends
```

Rounded to whole dong, each share is 33,333 and the three add up to 99,999. Give the missing dong to the last share so the total matches.

Remember to assign results back: `total.add(x)` returns a new object and leaves `total` alone.

## 3. Comparing `BigDecimal` with `compareTo`

`equals` treats `2.0` and `2.00` as different, because it also compares the number of digits after the point (the scale). An amount read from a `NUMERIC(12,2)` column comes back as `2.00`, and `equals` against `2.0` in your code is `false`. For money, write `a.compareTo(b) == 0`.

The database column has to be `DECIMAL`/`NUMERIC` as well. With `FLOAT` the error comes straight back.

## Follow-up questions

- **Is there an alternative to `BigDecimal`?** A `long` in the smallest unit (cents). Adding is fast, but you handle rounding of percentages yourself.
- **What about `BigDecimal.valueOf(0.1)`?** It gives exactly `0.1`, because it goes through `Double.toString`.
- **Trap:** Switching to `BigDecimal` but writing `new BigDecimal(0.1)` carries the `double` error right in.
