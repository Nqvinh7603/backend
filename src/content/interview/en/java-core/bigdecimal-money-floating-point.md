---
title: "Why is 0.1 + 0.2 != 0.3, and why not use double for money? How do you use BigDecimal correctly?"
level: mid
access: free
order: 230
tags: [bigdecimal, money, floating-point]
posts: [wrapper-bigdecimal-va-string, bien-va-kieu-du-lieu-java, hello-world-va-ba-loai-loi-java]
related: [java-integer-overflow, equals-hashcode-contract, java-wrapper-autoboxing-integer-cache]
---

## Short answer

`double` stores numbers in IEEE 754 binary, and 0.1 cannot be represented exactly in base 2 (like 1/3 in base 10), so `0.1 + 0.2` gives `0.30000000000000004`. Tiny errors accumulated over millions of transactions mean missing money. For money use `BigDecimal` created from a `String` or `BigDecimal.valueOf`, set scale and `RoundingMode` explicitly, and compare with `compareTo`; or store integers in the smallest unit (`long` cents, VND).

## Deep dive

```java
new BigDecimal(0.1);              // 0.1000000000000000055511151231257827...
new BigDecimal("0.1");            // exactly 0.1
BigDecimal.valueOf(0.1);          // 0.1 (via Double.toString)

BigDecimal price = new BigDecimal("19.99");
BigDecimal total = price.multiply(BigDecimal.valueOf(3))
                        .setScale(2, RoundingMode.HALF_UP);          // 59.97
BigDecimal share = total.divide(BigDecimal.valueOf(7), 2, RoundingMode.HALF_EVEN);
// total.divide(BigDecimal.valueOf(7)) -> ArithmeticException: non-terminating decimal

new BigDecimal("2.0").equals(new BigDecimal("2.00"));    // false: different scale
new BigDecimal("2.0").compareTo(new BigDecimal("2.00")); // 0
```

Rules for money:
- Never compare two `double`s with `==`; if you must use floating point (measurements, science), compare with a tolerance `Math.abs(a - b) < 1e-9`.
- Always pass scale and `RoundingMode` to `divide`, or it may throw.
- Round in one agreed place per business rule (per line or per invoice total); `HALF_EVEN` (banker's rounding) reduces bias when summing.
- Splitting money (installments, bill splitting): put the remainder into the last part so totals match.
- In the DB use `NUMERIC(19,4)`/`DECIMAL`, never `FLOAT`.

### BigDecimal as a HashMap key

`equals`/`hashCode` include scale, so `2.0` and `2.00` are different keys in a `HashMap`/`HashSet`, while a `TreeMap` (using `compareTo`) treats them as one. Normalize first with `stripTrailingZeros()` or a fixed `setScale`.

## Tips & follow-ups

- `BigDecimal` is immutable: `total.add(x)` does not change `total`; assign the result.
- `BigInteger.remainder` can be negative following the dividend's sign; `mod` is always non-negative (and requires a positive modulus).
- Senior angle: multi-currency systems store the currency code and ISO 4217 minor units (VND 0, USD 2) with the amount; consider a Money library (JSR 354).
- **Common misconception:** "`new BigDecimal(0.1)` is precise enough." The `double` constructor carries the full binary error.
