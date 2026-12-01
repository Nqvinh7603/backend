---
title: "Why is 0.1 + 0.2 != 0.3, and why not use double for money? How do you use BigDecimal correctly?"
level: mid
access: free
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
---

## Short answer

`double` is stored in binary, and **0.1 cannot be written exactly in base 2**, so `0.1 + 0.2` gives `0.30000000000000004`. For money use **`BigDecimal` built from a `String`** with an explicit scale and `RoundingMode`, or a **`long` in the smallest unit**.

```mermaid
flowchart TD
  A["0.1 + 0.2 as double"] -->|"0.1 repeats forever in base 2"| B["0.30000000000000004"]
  M["Need to handle money"] --> D["BigDecimal from String"]
  M --> E["long in cents"]
  D -->|"divide with scale, RoundingMode"| F["Compare with compareTo"]
```

**3 points to say:**

1. **0.1 has no exact base-2 form** (IEEE 754): the error is tiny, but over millions of transactions it becomes real money.
2. Create it with **`new BigDecimal("0.1")`** or `valueOf`, never the `double` constructor; always pass **scale and `RoundingMode`** to `divide`.
3. Compare with **`compareTo`** (`equals` includes scale: `2.0` differs from `2.00`); DB columns use **`NUMERIC`/`DECIMAL`**, not `FLOAT`.

## 1. Why is `0.1 + 0.2 != 0.3`?

`double` follows **IEEE 754** (binary floating point). 0.1 in base 2 repeats forever, so it is rounded the moment it is stored.

```java
System.out.println(0.1 + 0.2);         // 0.30000000000000004
System.out.println(0.1 + 0.2 == 0.3);  // false
```

Each error is tiny, but summed over millions of transactions it becomes real money.

## 2. How do you create a `BigDecimal` correctly?

```java
new BigDecimal(0.1);       // 0.1000000000000000055511151231257827... (carries the error)
new BigDecimal("0.1");     // exactly 0.1
BigDecimal.valueOf(0.1);   // 0.1 (goes through Double.toString)
```

Never use the constructor that takes a `double`.

## 3. How do you calculate and round?

```java
BigDecimal price = new BigDecimal("19.99");
BigDecimal total = price.multiply(BigDecimal.valueOf(3))
                        .setScale(2, RoundingMode.HALF_UP);       // 59.97
total.divide(BigDecimal.valueOf(7), 2, RoundingMode.HALF_EVEN);   // with scale: OK
total.divide(BigDecimal.valueOf(7));  // ArithmeticException (non-terminating decimal)
```

- **`divide`**: always pass a scale and a `RoundingMode`.
- **Immutable**: `total.add(x)` does not change `total`; assign the result.
- **`HALF_EVEN`** (banker's rounding): reduces drift when you round many times.

## 4. How do you compare two `BigDecimal`s?

| Method | `2.0` vs `2.00` | Note |
|---|---|---|
| `equals` | `false` | includes scale |
| `compareTo` | `0` (equal) | compares value only |
| `HashMap`/`HashSet` key | two different keys | uses `equals`/`hashCode` |
| `TreeMap` key | one key | uses `compareTo` |

Compare money with `compareTo`. For keys, normalize first with `stripTrailingZeros()` or a fixed `setScale`.

## Follow-up questions

- **If you must use floating point (measurement, science), how do you compare?** With a tolerance: `Math.abs(a - b) < 1e-9`, never `==`.
- **Splitting money into parts (installments, bill split)?** Put the remainder on the last part so the total matches.
- **Multiple currencies?** Store the currency code and its decimal digits per ISO 4217 (VND 0, USD 2); consider the Money API (JSR 354).
- **Trap:** "`new BigDecimal(0.1)` is precise enough." The `double` constructor brings the binary error with it.

::::deep[Rounding rules, DB column types, BigInteger mod]
- Round in one place agreed with the business: per line or per invoice total; pick one and write it down.
- DB columns: `NUMERIC(19,4)`/`DECIMAL` stay exact; `FLOAT`/`DOUBLE` have the same problem as Java `double`.
- `BigInteger.remainder` can be negative, following the dividend's sign; `mod` is never negative (and requires a positive divisor).
::::
