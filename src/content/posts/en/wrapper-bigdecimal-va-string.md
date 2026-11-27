---
title: "Object-oriented programming: wrapper classes, BigInteger/BigDecimal and String"
description: "Why money drifts by one đồng without an error and why comparing two ids with == only works up to 127; how to choose between double, long, BigDecimal, wrappers and String/StringBuilder; how to review AI-written money code."
date: 2026-11-17
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [wrapper-class, autoboxing, biginteger, bigdecimal, stringbuilder]
---

> **Object-oriented programming** series: [1. Classes, objects, access modifiers](/en/posts/lap-trinh-huong-doi-tuong) · [2. Immutability, equals/hashCode, final](/en/posts/bat-bien-equals-hashcode-va-final) · [3. Inheritance, encapsulation, polymorphism](/en/posts/ke-thua-dong-goi-va-da-hinh) · [4. Abstract classes and interfaces](/en/posts/abstract-class-va-interface) · **5. Wrappers, BigDecimal, String**

:::summary
```mermaid
flowchart LR
  D["double: 0.1 + 0.2"] --> D2["BigDecimal or long minor units"]
  R["Round per line"] --> R2["one rule, one place"]
  W["Long == Long"] --> W2["equals"]
  S["+= in a loop"] --> S2["StringBuilder, String.join"]
```

- `double` is binary: `0.1 + 0.2` gives `0.30000000000000004`; money uses `BigDecimal` or a `long` in the smallest unit.
- Build `BigDecimal` from a `String`, divide with a scale + `RoundingMode`, compare with `compareTo` because `equals` checks the scale.
- Rounding per line and rounding the total give different results; pick one rule and one place.
- Wrappers cache -128..127, so `==` only works by accident; unboxing `null` throws `NullPointerException`.
- `String` is immutable; concatenating in a loop is O(n²), use `StringBuilder` or `String.join`.

**Read on if:** your service handles money, splits bills or compares `Long` ids, or you're about to review money code an AI wrote.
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

## 1. The real problem

An invoice has three lines of 333,333 VND each, with 10% VAT. The cart rounds VAT per line and adds it up: **99,999 VND**. The accounting report computes VAT on the total: **100,000 VND**. Reconciliation flags a mismatch every day, and nothing throws.

## 2. Why money drifts without an error

**Key idea:** computers store numbers in a finite representation; every change of representation or rounding step is a place where money can silently go missing.

```mermaid
flowchart TD
  I["Input price: 0.1"] --> F{"Stored as?"}
  F -->|"double (binary)"| X["0.1000000000000000055...: wrong from the start"]
  F -->|"decimal with a scale"| Y["exactly 0.1"]
  Y --> Z{"Divide, apply VAT"}
  Z -->|"round per line"| A["99,999 VND"]
  Z -->|"round the total"| B["100,000 VND"]
```

This isn't a Java problem. JavaScript's `Number`, Go's `float64` and Python's `float` are all IEEE 754 binary; C# has `decimal`, Python has `Decimal`, PostgreSQL has `NUMERIC`.

| Source of error | Symptom | Root cause |
| --- | --- | --- |
| Binary numbers | `0.1 + 0.2 != 0.3`, totals off by billionths | 0.1 has no exact binary form |
| Rounding | one đồng apart between two screens | rounding in two places with two rules |
| Even splits | 100,000 VND split three ways sums to 99,999 | the remainder is dropped |
| Comparison | `2.0` and `2.00` are two keys, `Long` 128 isn't 128 | comparing the scale, or object identity instead of value |

## 3. Mental model

**Key idea:** for every number, ask what it counts, how exact it must be, and who rounds at which step; then pick the simplest type that's enough.

| Type | Use when | Don't use when |
| --- | --- | --- |
| `long` in the smallest unit (đồng, cents) | one currency, only adds and subtracts, needs speed | exchange rates, interest with many decimals |
| `BigDecimal` | money with multiplication, division, rates, tax | tight scientific loops that need speed |
| `double` | measurements, statistics, ML scores | money, quantities that must match exactly |
| `BigInteger` | integers beyond `long` (~9.2 × 10¹⁸): crypto, factorials | ordinary ids, counters |
| Wrappers (`Integer`, `Long`) | generics, values that may be absent (`null`) | hot loops; comparing with `==` |
| `StringBuilder` | building a string in a loop | a single `+` expression |

Three rules that keep money right:

- Round in **one place** agreed with accounting (per line or on the total), in a single function.
- An even split puts the remainder somewhere: the parts always add up to the total.
- The database column matches the Java type: `NUMERIC(19, 4)` for `BigDecimal`, `BIGINT` for `long`.

## 4. In Java

**Key idea:** four rules for `BigDecimal`, one for wrappers, one for strings.

```java
BigDecimal price = new BigDecimal("19.99");          // from a String, not a double
BigDecimal vat = price.multiply(new BigDecimal("0.10"))
        .setScale(0, RoundingMode.HALF_UP);          // round in exactly one place
BigDecimal share = total.divide(BigDecimal.valueOf(3),
        0, RoundingMode.DOWN);                       // always divide with scale + RoundingMode
boolean same = a.compareTo(b) == 0;                  // compare values, ignore the scale

Long userId = order.getUserId();
boolean owner = userId.equals(currentUser.getId());  // never == on wrappers

String csv = String.join(",", ids);                  // no += in a loop
```

Other languages: C# uses `decimal`; Python `decimal.Decimal` with `ROUND_HALF_EVEN`. Go has no standard decimal type, so teams use `int64` minor units or the `shopspring/decimal` library; Node.js uses integer minor units or `BigInt`. The code below was run on JDK 21.

::::deep[Wrapper classes: the primitive table, autoboxing and three traps]
Read [part 2 on immutable objects](/en/posts/bat-bien-equals-hashcode-va-final) first: wrappers, `BigDecimal` and `String` are all immutable. Three groups of "foundation" classes a Java backend uses every day and often gets wrong: wrapper classes, `BigInteger`/`BigDecimal`, and `String`/`StringBuilder`. Autoboxing is convenient but causes three traps: `==`, unboxing `null`, and the cost of creating objects.

**Picture it:** a wrapper is a box holding a number: two equal-looking boxes aren't necessarily the same box (`==`), and opening an empty box (`null`) blows up.

Wrappers go where a primitive won't fit: generics (`List<int>` is illegal), `null` values, utility methods. Wrappers are **immutable** and `final`.

| Primitive | Wrapper | | Primitive | Wrapper |
| --- | --- | --- | --- | --- |
| `byte` | `Byte` | | `float` | `Float` |
| `short` | `Short` | | `double` | `Double` |
| `int` | `Integer` | | `char` | `Character` |
| `long` | `Long` | | `boolean` | `Boolean` |

**Autoboxing / unboxing**: the compiler converts `int ↔ Integer`. `Integer c = a + b;` works because `a` and `b` are unboxed, added, and the result is boxed back.

```java
Integer a = 1, b = 2;
Integer c = a + b;                       // unbox, add, box: Integer.valueOf(a.intValue() + b.intValue())

int parsed = Integer.parseInt("42");     // String -> int
Integer boxed = Integer.valueOf("42");   // String -> Integer (uses the cache)
String bin = Integer.toBinaryString(10); // "1010"
int max = Integer.MAX_VALUE;             // 2147483647
Character.isDigit('7');                  // true
Boolean.parseBoolean("TRUE");            // true (case-insensitive)
Double.compare(0.1 + 0.2, 0.3);          // 1
```

:::pitfall[Wrapper `==`, `null` unboxing and boxing cost bite in production]{level=mid}
1. **`==`:** the cache covers -128 to 127, so `Integer x = 127, y = 127; x == y` is `true`, with 128 it's `false`. Use `equals`.
2. **Unboxing `null`:** `Integer count = map.get("x"); int c = count;` throws `NullPointerException` if the key is missing; `Integer` values from JPA or JSON can be `null`.
3. **Cost:** `Long sum = 0L; for (...) sum += i;` creates millions of `Long` objects; in hot loops use primitives or `IntStream`.
:::

:::pitfall[`list.remove(1)` on a `List<Integer>` removes by index, not by value]{level=junior}
To remove **the value** 1, call `list.remove(Integer.valueOf(1))`.
:::

:::pitfall[`new Integer(...)` is deprecated for removal: use `Integer.valueOf` or autoboxing]{level=mid}
Every wrapper constructor has been `@Deprecated` since Java 9 and `forRemoval = true` since Java 16 (JEP 390). `new Integer(2) == new Integer(2)` is `false`, `Integer.valueOf(2) == Integer.valueOf(2)` is `true` (the same cached object).
:::

The numeric wrappers extend `java.lang.Number` and implement `Comparable`, so they share `MIN_VALUE`/`MAX_VALUE`, `xxxValue()`, `compare`, `valueOf`/`parseXxx`.

Common mix-ups: `Double.MIN_VALUE` is the smallest **positive** value; `byteValue()`, `intValue()` truncate bits or drop the fraction without any error.
::::

::::deep[Numeric-wrapper API, radix, cache and old constructors]
The numeric wrappers: `Byte`, `Short`, `Integer`, `Long`, `Float`, `Double`. Radix overloads exist only on the **integral** wrappers.

| Group | Methods | Notes |
| --- | --- | --- |
| Constants | `MIN_VALUE`, `MAX_VALUE` | For `Float`/`Double`, `MIN_VALUE` is the smallest **positive** value (`4.9E-324`), not the most negative one. The most negative is `-Double.MAX_VALUE`. |
| Conversions (from `Number`) | `byteValue()`, `shortValue()`, `intValue()`, `longValue()`, `floatValue()`, `doubleValue()` | Narrowing truncates bits or drops the fraction: `Integer.valueOf(300).byteValue()` is `44`, `Double.valueOf(3.99).intValue()` is `3`. |
| Comparison | `compareTo(other)`, static `compare(a, b)` | Returns a negative number, zero or a positive number. |
| Strings | `toString()`, static `valueOf(String)` (returns the wrapper), static `parseInt(String)` / `parseDouble(String)`... (return the primitive) | Malformed input throws `NumberFormatException`. |
| Radix | `Integer.parseInt(s, radix)`, `Integer.valueOf(s, radix)`, `Integer.toString(i, radix)`, and the same on `Long`, `Short`, `Byte` | Only on the **integral** wrappers. |

```java
Integer.parseInt("ff", 16);        // 255
Integer.valueOf("1010", 2);        // 10
Integer.toString(255, 2);          // "11111111"
Long.parseLong("zz", 36);          // 1295
Integer.valueOf(5).compareTo(7);   // -1
Double.valueOf(9.75).intValue();   // 9
```

:::pitfall[`Double` has no `parseDouble(String, radix)` or `valueOf(String, radix)`]{level=junior}
A commonly seen UML of `Integer` and `Double` lists `Double.valueOf(String, int radix)` and `Double.parseDouble(String, int radix)`. Neither exists in the JDK: radix overloads only exist on `Byte`, `Short`, `Integer` and `Long`. `Double.parseDouble` accepts only decimal strings or hex floating-point strings like `"0x1p4"` (which is 16.0).
:::

:::til[The `Integer` cache can be widened with `-XX:AutoBoxCacheMax`]{level=senior}
The JLS only requires caching -128 to 127. On HotSpot, `-XX:AutoBoxCacheMax=<n>` raises the cache's upper bound for `Integer` only (`Long`, `Short` and `Byte` stay at -128..127). One more reason never to rely on `==` for wrappers: the result can change with a JVM flag.
:::

**A mapping table that's often wrong:** it has no `int` row and maps `long → Integer`. The correct pairs are `int → Integer` and `long → Long`.

**Old constructors:** a common presentation treats `Integer x = new Integer(2)` as equivalent to `Integer x = 2`, and `int i = new Integer(1)` as equivalent to `int i = 1`. They aren't: `new` always creates a new object. The deprecation covers every wrapper (`new Integer(..)`, `new Long(..)`, `new Double(..)`, `new Boolean(..)`...); `Integer.valueOf(..)` and autoboxing reuse cached objects for -128 to 127. Either way, always compare wrappers with `equals`.

Besides `IntStream`, hot loops can use a primitive-collections library.
::::

::::deep[BigInteger and BigDecimal: the API, mod vs remainder, three traps]
A `long` tops out around 9.2 × 10¹⁸ and a `double` isn't exact: huge integers use `BigInteger`, money uses `BigDecimal`. Trap #1: `new BigDecimal(0.1)` gives `0.1000000000000000055...`; `2.0.equals(2.00)` is `false`.

| Class | Inside | Used for |
| --- | --- | --- |
| **`BigInteger`** | Integers of arbitrary size, bounded only by memory | Cryptography (RSA), large factorials, very large IDs |
| **`BigDecimal`** | Unscaled value (`BigInteger`) + `scale` (digits after the decimal point) | **The standard for money** |

Both are immutable: `add`, `subtract`, `multiply`, `divide`, `remainder`/`mod`, `pow` return a new object, so you must reassign the result.

```java
BigInteger big = BigInteger.TWO.pow(100);                 // 1267650600228229401496703205376
BigInteger r = new BigInteger("123456789123456789").mod(BigInteger.valueOf(97));

BigInteger[] qr = BigInteger.valueOf(17).divideAndRemainder(BigInteger.valueOf(5));   // [3, 2]: quotient and remainder in one division
BigInteger p = BigInteger.probablePrime(64, new SecureRandom());   // a random 64-bit prime (with a vanishingly small error chance)
BigInteger next = BigInteger.valueOf(100).nextProbablePrime();      // 101

BigDecimal price = new BigDecimal("19.99");               // build from a String
BigDecimal qty = BigDecimal.valueOf(3);
BigDecimal total = price.multiply(qty);                    // 59.97
total = total.add(new BigDecimal("0.03"));                 // 60.00 (reassign: it's immutable)
```

:::pitfall[`BigInteger.remainder` keeps the dividend's sign, while `mod` is never negative]{level=mid}
`-7 remainder 5` is `-2` (like `%`); `-7 mod 5` is `3`, always in `[0, m)` (like `Math.floorMod(-7, 5)`). For a shard number or ring index from a value that might be negative: use `mod`.
:::

:::pitfall[`BigDecimal`: `double` constructor, `equals` vs `compareTo`, division without a scale]{level=senior}
```java
new BigDecimal(0.1);          // 0.1000000000000000055511151231257827021181583404541015625  (WRONG)
new BigDecimal("0.1");        // 0.1  (correct)
BigDecimal.valueOf(0.1);      // 0.1  (correct: goes through Double.toString)

new BigDecimal("2.0").equals(new BigDecimal("2.00"));          // false: equals compares scale too
new BigDecimal("2.0").compareTo(new BigDecimal("2.00")) == 0;  // true: use compareTo for value equality

BigDecimal.ONE.divide(new BigDecimal("3"));                    // ArithmeticException: non-terminating decimal
BigDecimal.ONE.divide(new BigDecimal("3"), 4, RoundingMode.HALF_UP);   // 0.3333
```

Build from a `String` or use `valueOf`, **never the `double` constructor**; every division needs an explicit scale and `RoundingMode` (or a `MathContext`); compare values with `compareTo`.
:::
::::

::::deep[Rounding: HALF_UP or HALF_EVEN, BigDecimal or long]
:::tradeoff[Money: `HALF_UP` vs `HALF_EVEN`, `BigDecimal` vs `long` in the smallest unit]{level=senior}
| Choice | When |
| --- | --- |
| `HALF_UP` | Everyday rounding |
| `HALF_EVEN` (banker's rounding) | Aggregating many values: reduces cumulative bias |
| `BigDecimal` | Exact, but slower and verbose |
| `long` in the smallest unit (cents, đồng) | Faster, but you handle rounding and currency yourself |

The database column is something like `NUMERIC(19, 4)`, **never `FLOAT`**.
:::

You also have to decide **where** to round: 10% VAT on three lines of 333,333 VND, rounding per line and adding gives 99,999 VND, rounding the VAT of the total gives 100,000 VND.
::::

::::deep[Rounding money and BigDecimal in real systems]
- A negative modulus throws `ArithmeticException: BigInteger: modulus not positive`.
- A consequence of `equals` comparing the scale: as `HashMap`/`HashSet` keys, `2.0` and `2.00` are different keys; normalize with `stripTrailingZeros()` first.
- [Airline booking: a double-entry ledger and change history](/en/posts/dat-ve-may-bay-booking-ledger-lich-su) (the "sum of rounded VAT lines differs from the VAT on the total" pitfall) explains why that one-dong difference makes reconciliation fail every day, and how to settle on a single rounding rule.
- In a Spring app: [the cart and checkout post](/en/posts/gio-hang-va-dat-hang-spring) keeps money in `BigDecimal`, snapshots the price on each order line at checkout and computes the order total from the lines in exactly one place.
::::

::::deep[String, StringBuilder and StringBuffer]
Every "modifying" `String` method (`concat`, `replace`, `toUpperCase`, `substring`...) returns a new string; to modify many times, use `StringBuilder`.

| Why `String` is immutable | Reason |
| --- | --- |
| **The string pool** | Identical literals share one object; only safe if nobody can change it |
| **Security** | File paths, URLs and class names can't be altered after being passed around |
| **Thread safety**, a **cached hash** | Strings make excellent `HashMap` keys |

```java
String s1 = "hi";
String s2 = "hi";                 // same pooled object as s1
String s3 = new String("hi");     // a new object on the heap
s1 == s2;          // true
s1 == s3;          // false
s1.equals(s3);     // true: always compare strings with equals
s1 == s3.intern(); // true: intern() returns the pooled copy
```

**`StringBuilder`** modifies an internal character array in place; methods return the same `sb`, so calls chain.

```java
StringBuilder sb = new StringBuilder("abc");
sb.reverse().insert(0, '>').append(42);   // ">cba42": methods return the same sb, so calls chain
String result = sb.toString();

StringBuilder hello = new StringBuilder("Hello, World");
hello.deleteCharAt(5);           // "Hello World": remove one character by index
hello.replace(0, 5, "Hi");       // "Hi World": replaces [0, 5); the end index is exclusive
hello.replace(2, 100, "!");      // "Hi!": an end past the length is clamped to length()
```

:::tradeoff[`String` vs `StringBuilder` vs `StringBuffer`]{level=mid}
| | `String` | `StringBuilder` | `StringBuffer` |
| --- | --- | --- | --- |
| Mutable | No | Yes | Yes |
| Thread-safe | Yes (immutable) | No | Yes (`synchronized` methods) |
| Use it for | Almost everything | Building strings in loops | Legacy code; rarely needed |

`+` in a single expression is already optimized by the compiler; concatenating **in a loop** creates a new `String` and copies on every iteration, which is O(n²):

```java
String csv = "";
for (String id : ids) csv += id + ",";         // O(n²): n intermediate strings

StringBuilder sb = new StringBuilder(ids.size() * 8);
for (String id : ids) sb.append(id).append(','); // O(n)

String joined = String.join(",", ids);           // the cleanest option for this case
```
:::
::::

::::deep[String internals: compact strings, the heap-resident pool, newer methods]
:::til[Compact strings (Java 9) and a heap-resident string pool]{level=mid}
Since Java 9, *compact strings* store Latin-1-only strings with one byte per character instead of two, which noticeably shrinks the heap. The string pool lives on the heap (since Java 7), so it's garbage-collected like everything else. Methods worth knowing: `isBlank`, `strip`, `repeat`, `lines` (Java 11), text blocks `"""` (Java 15), and `formatted` (Java 15).
:::

- `StringBuilder` methods: `append`, `insert`, `delete`, `deleteCharAt`, `replace`, `reverse`, `setCharAt`; the internal array grows automatically.
- `+` in a single expression: since Java 9 the compiler uses `invokedynamic` and `StringConcatFactory`.
::::

## 5. Working with AI

**Key idea:** AI writes money code that looks tidy and passes tests with round numbers; what you must check yourself is where it rounds, where the remainder goes and how it compares.

**Hand to the AI:** generate boundary tests (split 100,000 by 3, 7 and 0; negative amounts; `null`). Write a property test "the parts add up to the total", port old `double` code to `BigDecimal` and let you review each rounding step.

**Check in AI-written code:**

- [ ] No `new BigDecimal(double)`; values come from a `String`, `valueOf` or a `NUMERIC` column.
- [ ] Every `divide` has a scale and a `RoundingMode` (or a `MathContext`).
- [ ] Rounding lives in one function; `grep -n "setScale\|RoundingMode"` isn't spread across the service.
- [ ] Even splits handle the remainder; there's a test for `sum(parts) == total`.
- [ ] `BigDecimal` is compared with `compareTo`; it isn't a `HashMap` key without `stripTrailingZeros()`.
- [ ] No `==` between two `Integer`/`Long`; no unboxing of values that may be `null` (maps, JPA, JSON).
- [ ] No string `+=` inside large loops.

**Sample prompt:**

```text
The invoice function below uses BigDecimal.
1. List every rounding step (setScale, divide, RoundingMode) and the rule each one uses.
2. Point out where a remainder can be lost or counted twice in an even split.
3. List every comparison of BigDecimal, Integer and Long, and say which ones compare identity or scale.
4. Write JUnit tests with 100000/3, 200000/3 and a line whose price is null; they must fail on the current code if it's wrong.
Don't change the code until I agree with the list above.
```

## 6. Exercises for the AI era

**Key idea:** practise judgment on money code: find the lost đồng, choose a storage type, read an incident that only happens in production.

### Exercise 1: Review the bill-splitting function an AI wrote

An AI generated a function that splits a bill evenly between `n` people, described as "exact to the đồng because it uses `BigDecimal` and `HALF_UP`". Find the bug, name a test that proves it, then fix it.

```java
BigDecimal[] split(BigDecimal total, int n) {
    BigDecimal share = total.divide(BigDecimal.valueOf(n), 0, RoundingMode.HALF_UP);
    BigDecimal[] parts = new BigDecimal[n];
    Arrays.fill(parts, share);
    return parts;
}
```

::::deep[Solution to Exercise 1: the remainder has to go somewhere]
The bug: each part is rounded on its own, so the parts don't add up to the total. `BigDecimal` is exact, but rounding n times is wrong n times.

```text
100000 ai=[33333, 33333, 33333] sum=99999   (one đồng lost)
200000 ai=[66667, 66667, 66667] sum=200001  (one đồng overcharged)
```

The test: for `total` from 1 to 1,000,000 and `n` from 1 to 10, `assertEquals(0, sum(split(total, n)).compareTo(total))`. The fix: round down, then hand out the remainder to the first parts.

```java
BigDecimal[] split(BigDecimal total, int n) {
    BigDecimal share = total.divide(BigDecimal.valueOf(n), 0, RoundingMode.DOWN);
    BigDecimal[] parts = new BigDecimal[n];
    Arrays.fill(parts, share);
    BigDecimal rest = total.subtract(share.multiply(BigDecimal.valueOf(n)));
    for (int i = 0; rest.signum() > 0; i++, rest = rest.subtract(BigDecimal.ONE))
        parts[i] = parts[i].add(BigDecimal.ONE);
    return parts;
}
// 100000 fixed=[33334, 33333, 33333] sum=100000
// 200000 fixed=[66667, 66667, 66666] sum=200000
```

Senior note: who gets the extra đồng is a business decision (the first person, the payer, or random); ask instead of letting the AI pick. The function assumes `total` is non-negative and a whole number of đồng.
::::

### Exercise 2: Choose how a wallet stores money

The wallet supports VND (0 decimals), USD (2) and BHD (3); it converts at exchange rates with 6 decimals; 5,000 transactions per second. The AI offers two options: **`long` in the smallest unit** and **`BigDecimal` + a `NUMERIC(19, 4)` column**. Pick one, explain why, then say what would change your choice.

::::deep[Solution to Exercise 2]
- Balances and ledger entries: a `long` in each currency's smallest unit (stored with the currency code and its number of decimals), because it only adds and subtracts, is fast, and has no scale to get wrong. A `long` holds ~9.2 × 10¹⁸ units, more than any wallet needs.
- Conversion: compute in `BigDecimal` with the full rate, round **once** to the target currency's smallest unit, then store a `long`. Post the rounding difference to a separate account for reconciliation.
- A single `NUMERIC(19, 4)` for every currency breaks for BHD if it ever needs more digits, and lets fractional đồng into VND without a constraint.
- The choice flips when there's a single currency but heavy tax or interest math (use `BigDecimal` end to end), or when the team already has a shared `Money` library (JSR 354 / Moneta).
::::

### Exercise 3: Read an incident

After a wide launch, some users opening their own orders get `403 Forbidden`. The log: `userId=128 owner=128 allowed=false`, `userId=97 owner=97 allowed=true`. Integration tests with 50 sample users are all green. The permission check is `if (order.getUserId() == currentUser.getId())`, and both return `Long`. Diagnose it, say what you do in the next 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 3]
- Diagnosis: `==` compares object identity. `Long.valueOf` caches -128..127, so ids ≤ 127 happen to share an object; from 128 on they're two different objects.

```text
Long 127 == 127 -> true
Long 128 == 128 -> false
128.equals(128) -> true
```

- 15 minutes: hotfix to `Objects.equals(a, b)` (safe even when one side is `null`), deploy, and watch `allowed=false` drop to 0.
- Root cause: `grep -rn " == .*getId()"` for similar spots; turn on a static-analysis rule (SpotBugs `RC_REF_COMPARISON`, IntelliJ "Number comparison using ==") in CI; use sample ids above 127 in test data.
::::

::::deep[API drill: calling methods of the wrapper, String, StringBuilder, BigInteger and BigDecimal classes (JDK 21)]
**Task:** write a snippet that calls typical methods of each class and prints the results, to check the cache, radixes, `mod` and money rounding.

```java
// Wrappers
int n = Integer.parseInt("2024");
Integer cached1 = 100, cached2 = 100;
System.out.println(cached1 == cached2);                    // true (within the cache)
System.out.println(Integer.valueOf(1000).equals(1000));    // true
System.out.println(Integer.toHexString(255) + " " + Long.MAX_VALUE + " " + Character.toUpperCase('a'));
System.out.println(Integer.compare(3, 7) + " " + Integer.sum(3, 7) + " " + Integer.bitCount(7));
System.out.println(Integer.valueOf(1000).doubleValue() + " " + Double.valueOf(9.75).intValue());   // 1000.0 9
System.out.println(Integer.parseInt("777", 8) + " " + Integer.toString(255, 16) + " " + Integer.MIN_VALUE);   // 511 ff -2147483648

// String
String s = "  Backend Java  ";
System.out.println(s.strip().toLowerCase().replace("java", "Spring"));   // "backend Spring"
System.out.println("a,b,,c".split(",").length);           // 4
System.out.println("ha".repeat(3) + " " + "abc".contains("b") + " " + "abc".indexOf('c'));
System.out.println(String.join("-", List.of("2026", "11", "17")));       // 2026-11-17
System.out.println("Hi %s, you are %d".formatted("Vinh", 28));

// StringBuilder
StringBuilder sb = new StringBuilder();
for (int i = 1; i <= 5; i++) sb.append(i).append(i < 5 ? "," : "");
sb.insert(0, '[').append(']');
System.out.println(sb + " " + sb.length() + " " + sb.reverse());         // [1,2,3,4,5] 11 ]5,4,3,2,1[
sb.reverse().deleteCharAt(0).replace(sb.length() - 1, sb.length(), "");
System.out.println(sb);                                                   // 1,2,3,4,5

// BigInteger: 30! is far beyond long
BigInteger fact = BigInteger.ONE;
for (int i = 2; i <= 30; i++) fact = fact.multiply(BigInteger.valueOf(i));
System.out.println(fact + " " + fact.bitLength() + " bits " + BigInteger.valueOf(97).isProbablePrime(20));
BigInteger[] qr = fact.divideAndRemainder(BigInteger.valueOf(1_000_000_007));
System.out.println(qr[1] + " " + BigInteger.valueOf(-7).mod(BigInteger.valueOf(5)) + " " + BigInteger.valueOf(1000).nextProbablePrime());   // 109361473 3 1009

// BigDecimal: money math
BigDecimal price = new BigDecimal("199000");
BigDecimal vat = price.multiply(new BigDecimal("0.08")).setScale(0, RoundingMode.HALF_UP);
BigDecimal perPerson = price.add(vat).divide(BigDecimal.valueOf(3), 0, RoundingMode.HALF_EVEN);
System.out.println(vat + " " + price.add(vat) + " " + perPerson);        // 15920 214920 71640
System.out.println(new BigDecimal("1.10").stripTrailingZeros().toPlainString());   // 1.1
```
::::

## Remember

- [ ] Explain why `0.1 + 0.2` isn't `0.3` in every language that uses IEEE 754, and choose `long` or `BigDecimal` for money.
- [ ] Write a correct `BigDecimal` division; explain how `equals` differs from `compareTo`.
- [ ] Decide between rounding per line and on the total; split evenly without losing a đồng.
- [ ] Tell `BigInteger.mod` from `remainder`; know which one to use for a shard index.
- [ ] Explain why `Integer a = 127, b = 127; a == b` is `true` but `false` with 128; know where `null` unboxing happens (maps, JPA, JSON).
- [ ] Explain why concatenating in a loop is O(n²) and when `+` is still fine.
- [ ] Review AI-written money code with the checklist in section 5 and ask for a `sum(parts) == total` test.

References (checked November 2026): [`BigDecimal` Javadoc (JDK 25)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/math/BigDecimal.html), [JEP 390 warnings for value-based classes](https://openjdk.org/jeps/390), [JEP 254 compact strings](https://openjdk.org/jeps/254), [JEP 280 indify string concatenation](https://openjdk.org/jeps/280).

## Useful phrases for interviews

- "For money, I use `BigDecimal` **built from strings**, with an **explicit rounding mode**, and I compare with `compareTo`."
- "Comparing `Integer`s with `==` only works **by accident** inside the cache range, so I always use `equals`."
- "Strings are **immutable**, so concatenating in a loop is quadratic; I'd use a `StringBuilder` or `String.join`."
- "The wrapper constructors are **deprecated for removal**, so I use `valueOf` or plain autoboxing."
- "A narrowing conversion like `byteValue()` **silently truncates**, so I validate the range first."
- "`Double.MIN_VALUE` is the **smallest positive** double, not the most negative one."
- "`BigInteger.mod` is **never negative**, so I use it for shard or ring indexes."
- "For an export of millions of rows, I'd **stream line by line** instead of building one giant string."
