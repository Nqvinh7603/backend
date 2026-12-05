---
title: "Object-oriented programming: wrapper classes, BigInteger/BigDecimal and String"
description: "Why money drifts by one đồng without an error and why comparing two ids with == only works up to 127; how to choose between double, long, BigDecimal, wrappers and String/StringBuilder; how to review AI-written money code."
date: 2026-11-17
area: oop-design
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [wrapper-class, autoboxing, biginteger, bigdecimal, stringbuilder]
---

> **Object-oriented programming** series: [1. Classes, objects, access modifiers](/en/posts/lap-trinh-huong-doi-tuong) · [2. Immutability, equals/hashCode, final](/en/posts/bat-bien-equals-hashcode-va-final) · [3. Inheritance, encapsulation, polymorphism](/en/posts/ke-thua-dong-goi-va-da-hinh) · [4. Abstract classes and interfaces](/en/posts/abstract-class-va-interface) · **5. Wrappers, BigDecimal, String**

:::summary
```mermaid
flowchart LR
  D["double: 0.1 + 0.2"] --> D2["BigDecimal or long in the smallest unit"]
  R["Rounding per line"] --> R2["one rule, one place"]
  W["Long == Long"] --> W2["equals"]
  S["+= in a loop"] --> S2["StringBuilder"]
```

- `double` is binary: `0.1 + 0.2` gives `0.30000000000000004`; money uses **`BigDecimal`** or a **`long` in the smallest unit**.
- Build `BigDecimal` from a `String`, divide with a scale + `RoundingMode`, compare with **`compareTo`** because `equals` also compares scale.
- Rounding per line or on the total gives different results; settle on **one rule in one place**.
- Wrappers cache -128..127, so `==` is only right by accident; unboxing `null` throws `NullPointerException`.
- `String` is immutable; concatenating in a loop is O(n²); use `StringBuilder` or `String.join`.

**Read on if:** your service computes money, splits bills, or compares `Long` ids.
:::

::::sheet
### Wrappers and autoboxing
Primitives aren't objects, so each has an immutable, `final` **wrapper** that works in generics and accepts `null`. **Autoboxing**: the compiler converts `int ↔ Integer` for you.

| Primitive | Wrapper |
| --- | --- |
| `int` | `Integer` |
| `long` | `Long` |
| `double` | `Double` |
| `char`, `boolean` | `Character`, `Boolean` |

### Three wrapper traps
`Integer.valueOf` **caches** -128 to 127, so `==` only happens to work in that range. Unboxing `null` throws **NullPointerException**.

```java
Integer x = 127, y = 127;  x == y;  // true
Integer a = 128, b = 128;  a == b;  // false
a.equals(b);                        // true
Integer count = map.get("x");
int c = count;          // NPE if the key is missing
list.remove(1);         // removes index 1, not value 1
```

### BigDecimal for money
`double` is binary and can't represent 0.1 exactly. **BigDecimal** = an unscaled integer + a **scale**; it is the standard for money.

- Create from a `String` or `valueOf`, never a `double`
- Always divide with a scale + `RoundingMode`
- Compare values with `compareTo`; `equals` also compares scale
- DB column `NUMERIC(19, 4)`, never `FLOAT`

### BigInteger: mod and remainder
**BigInteger** is an integer of any size (RSA, huge factorials). `remainder` keeps the dividend's sign like `%`; **mod** is always in `[0, m)`.

| Operation | Result |
| --- | --- |
| `-7 remainder 5` | `-2` |
| `-7 mod 5` | `3` |
| `mod` with a negative modulus | `ArithmeticException` |

### String and StringBuilder
**String** is immutable: safe to share in the string pool, thread-safe, hash cached. Concatenating in a loop creates a new string each pass, **O(n²)**.

```mermaid
flowchart TD
  A{"Where are you joining strings?"} -->|"One expression"| B["Use +, the compiler optimizes"]
  A -->|"Inside a loop"| C["StringBuilder: O(n)"]
  A -->|"A list with a separator"| D["String.join"]
  A -->|"Shared across threads"| E["StringBuffer, rarely needed"]
```

### Remember
- Always compare wrappers and strings with `equals`.
- `new Integer(..)` is deprecated for removal; use `valueOf` or autoboxing.
- `Double.MIN_VALUE` is the smallest positive value, not a negative.
- Shard index from a possibly negative number: use `mod`.
### Interview points
- `Integer a = 1000, b = 1000; a == b`? → `false`, outside the -128..127 cache.
- Why not `double` for money? → It can't represent 0.1 exactly.
- `BigDecimal` as a `HashMap` key? → `2.0` and `2.00` are different keys.
### Common mistakes
- `new BigDecimal(0.1)` gives `0.1000000000000000055...`.
- Dividing 1 by 3 with `divide` and no scale throws `ArithmeticException`.
- `Long sum += i` in a hot loop creates millions of objects.
::::

::::lab
**Task:** Split a MiniWallet buy-now-pay-later order (Phase 6, `bnpl-service`) into n installments that add up to the last dong, and keep the credit limit safe when many orders arrive at once.

**Write yourself:** `Installments.split`, the limit check in `BnplService.purchase`, the invariant test · **Agent may help with:** Flyway `V1`, the controller.

1. Write `Installments.split(long total, int n)`: each installment is `total / n`, the last one adds the remainder. Money is whole dong (`long`), never `double`.
2. Write an invariant test: for `total` in `{7, 999_999, 1_000_001, 12_345_678}` and `n` from 2 to 7, the installments add up to exactly `total`.
3. Try the same division with `BigDecimal`: `new BigDecimal("1000000").divide(BigDecimal.valueOf(3))`, then `divide(BigDecimal.valueOf(3), 0, RoundingMode.DOWN)`.
4. Reserve credit with one statement, `UPDATE credit_line SET used = used + :x WHERE account_id = :id AND credit_limit - used >= :x`; 0 rows means `422 CREDIT_LIMIT_EXCEEDED`.
5. Fire 10 orders of 300,000 at once against a 1,000,000 limit; print how many got `201`, how many `422`, and the credit left.

### What you should see
```text
split(1000000, 3) = [333333, 333333, 333334], sum = 1000000
divide(3)          -> ArithmeticException: Non-terminating decimal expansion; no exact representable decimal result.
divide(3, 0, DOWN) = 333333
10 concurrent purchases of 300000, limit 1000000 -> 201 x 3, 422 x 7, available = 100000
```

### Break it
Turn step 4 into read-then-write: `SELECT credit_limit - used` in Java, and if it is enough, `UPDATE credit_line SET used = ?`. Fire the 10 orders a few times: some run gives more than 3 `201`s while `used` ends lower than the sum of accepted orders, because the writes overwrite each other. The limit is exceeded and the books do not show it.

### Questions the agent asks you
- Put the remainder on the first installment or the last: what changes for the customer and for reconciliation?
- One account gets 1,000 orders a second: where does the single-row `UPDATE` on `credit_line` become the bottleneck?
- An order with 1 of 3 installments paid is refunded: how much credit comes back?
::::

## 1. The problem

An invoice has three lines of 333,333 VND each, with 10% VAT. The cart screen rounds VAT per line and sums: **99,999 VND**. The accounting report computes VAT on the total: **100,000 VND**. Reconciliation flags a mismatch every day, with no exception anywhere.

## 2. Key idea

Machines store numbers in finite representations; every change of representation or rounding is a place where money can silently disappear. Not just Java: JavaScript's `Number`, Go's `float64` and Python's `float` are all binary IEEE 754.

| Source of error | Symptom | Root cause |
| --- | --- | --- |
| Binary numbers | `0.1 + 0.2 != 0.3` | 0.1 has no exact binary representation |
| Rounding | 1 VND off between two screens | rounding in two places with two rules |
| Even splits | 100,000 VND split 3 ways gives 99,999 | the remainder is dropped |
| Comparison | `2.0` and `2.00` are two keys; `Long` 128 isn't 128 | scale is compared; object addresses are compared |

### 2.1 Which type?

| Type | Use when | Don't use when |
| --- | --- | --- |
| `long` in the smallest unit | one currency, only addition and subtraction, speed matters | exchange rates, many-decimal interest |
| `BigDecimal` | money with multiplication, division, rates, tax | scientific computing that needs speed |
| `double` | measurements, statistics, ML scores | money, quantities that must match exactly |
| `BigInteger` | integers beyond `long` (~9.2 × 10¹⁸) | ordinary ids, counters |
| Wrappers (`Integer`, `Long`) | generics, values that may be absent | hot loops; `==` comparisons |

### 2.2 Three rules that keep money right

- Round in **one place**, agreed with accounting (per line or on the total), in a single function.
- When splitting evenly, the remainder must go somewhere: the parts always sum to the total.
- Database columns match the Java type: `NUMERIC(19, 4)` for `BigDecimal`, `BIGINT` for `long`.

## 3. In Java

```java
BigDecimal price = new BigDecimal("19.99");          // from a String, never a double
new BigDecimal(0.1);                                 // 0.1000000000000000055511151231257827...
BigDecimal vat = price.multiply(new BigDecimal("0.10"))
        .setScale(0, RoundingMode.HALF_UP);          // round in exactly one place
BigDecimal share = total.divide(BigDecimal.valueOf(3),
        0, RoundingMode.DOWN);                       // divide always with a scale + RoundingMode
new BigDecimal("2.0").equals(new BigDecimal("2.00"));     // false: different scale
new BigDecimal("2.0").compareTo(new BigDecimal("2.00"));  // 0

Long a = 128L, b = 128L;
a == b;                                              // false; Objects.equals(a, b) -> true

String csv = String.join(",", ids);                  // instead of += in a loop
```

`HALF_EVEN` (banker's rounding) reduces accumulated bias when aggregating many numbers; choose it with accounting. Other languages: C# `decimal`; Python `decimal.Decimal`; Go uses `int64` in the smallest unit or `shopspring/decimal`.

::::deep[Inside wrappers and String]
- **Autoboxing**: `Integer c = a + b` unboxes, adds, then calls `Integer.valueOf(...)`. `Integer.valueOf` guarantees caching for -128..127; outside that range you get new objects.
- **Unboxing `null`**: `int x = map.get("k")` with a missing key throws `NullPointerException`. Common with maps, nullable JPA columns and JSON missing fields.
- **`String` is immutable** for the string pool (identical literals share an object), security, and a cached hash. `"hi" == "hi"` is `true` (same pool entry), `new String("hi") == "hi"` is `false`.
- **Compact strings** (Java 9): Latin-1 strings use 1 byte per character. A single `+` expression is optimized by the compiler; only loops need a `StringBuilder`.
::::

## 4. Working with AI

**Give the AI:** boundary tests (100,000 split by 3, 7, 0; negatives; `null`), a property test "parts sum to the total", migrating `double` code to `BigDecimal`.

**Check in AI-written code:**

- [ ] No `new BigDecimal(double)`.
- [ ] Every `divide` has a scale and a `RoundingMode`.
- [ ] Rounding lives in exactly one function; `setScale` isn't scattered across services.
- [ ] Even splits handle the remainder; a `sum(parts) == total` test exists.
- [ ] No `==` between two `Integer`s or `Long`s.

## 5. Exercises

### Exercise 1: A bill-splitting function

The AI says "accurate to the last VND because it uses `BigDecimal` and `HALF_UP`":

```java
BigDecimal[] split(BigDecimal total, int n) {
    BigDecimal share = total.divide(BigDecimal.valueOf(n), 0, RoundingMode.HALF_UP);
    BigDecimal[] parts = new BigDecimal[n];
    Arrays.fill(parts, share);
    return parts;
}
```

Find the bug, name a test that proves it, fix it.

::::deep[Solution to Exercise 1]
Each part is rounded independently, so the parts don't sum to the total: 100,000 split 3 ways gives `[33333, 33333, 33333]` = 99,999 (1 VND lost); 200,000 gives `[66667, 66667, 66667]` = 200,001 (1 VND overcharged).

Test: for `total` from 1 to 1,000,000 and `n` from 1 to 10, `sum(split(total, n)).compareTo(total) == 0`.

Fix: round **down**, then add 1 VND to the first `remainder` parts (`remainder = total - share × n`). Who gets the extra VND is a business decision: ask, don't let the AI pick.
::::

### Exercise 2: 403s for user ids from 128

Some users get `403` opening their own orders. Logs: `userId=128 owner=128 allowed=false`, `userId=97 owner=97 allowed=true`. Code: `if (order.getUserId() == currentUser.getId())`, both returning `Long`. Diagnose, the 15-minute action, the root fix.

::::deep[Solution to Exercise 2]
- **Diagnosis**: `==` compares object addresses. `Long.valueOf` caches -128..127, so ids ≤ 127 happen to share an object; from 128 on they're two objects.
- **15 minutes**: hotfix with `Objects.equals(a, b)`, deploy, watch `allowed=false` drop to 0.
- **Root fix**: enable a static analysis rule (SpotBugs `RC_REF_COMPARISON`) in CI; test data uses ids above 127.
::::

## Summary

- Money uses `BigDecimal` or a `long` in the smallest unit, never `double`.
- `BigDecimal` from `String`, `divide` with a scale and `RoundingMode`, compare with `compareTo`.
- Round in one place; even splits lose nothing.
- Compare wrappers with `equals`; watch out for unboxing `null`.
- Concatenate in loops with `StringBuilder`.

Read more: [Flight booking: bookings, ledger and history](/en/posts/dat-ve-may-bay-booking-ledger-lich-su).

## Useful phrases for interviews

- "For money, I use `BigDecimal` **built from strings**, with an **explicit rounding mode**, and I compare with `compareTo`."
- "Comparing `Integer`s with `==` only works **by accident** inside the cache range, so I always use `equals`."
- "Strings are **immutable**, so concatenating in a loop is quadratic; I'd use a `StringBuilder` or `String.join`."
- "The wrapper constructors are **deprecated for removal**, so I use `valueOf` or plain autoboxing."
- "A narrowing conversion like `byteValue()` **silently truncates**, so I validate the range first."
- "`Double.MIN_VALUE` is the **smallest positive** double, not the most negative one."
- "`BigInteger.mod` is **never negative**, so I use it for shard or ring indexes."
- "For an export of millions of rows, I'd **stream line by line** instead of building one giant string."
