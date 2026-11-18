---
title: "Object-oriented programming: wrapper classes, BigInteger/BigDecimal and String"
description: "Wrapper classes and autoboxing, the shared numeric-wrapper API, the deprecated wrapper constructors, BigInteger/BigDecimal for money, immutable String and StringBuilder."
date: 2026-11-17
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [wrapper-class, autoboxing, biginteger, bigdecimal, stringbuilder]
---

> **Object-oriented programming** series: [1. Classes, objects, access modifiers](/en/posts/lap-trinh-huong-doi-tuong) · [2. Immutability, equals/hashCode, final](/en/posts/bat-bien-equals-hashcode-va-final) · [3. Inheritance, encapsulation, polymorphism](/en/posts/ke-thua-dong-goi-va-da-hinh) · [4. Abstract classes and interfaces](/en/posts/abstract-class-va-interface) · [5. UML, class relationships](/en/posts/lap-trinh-huong-doi-tuong-phan-2) · **6. Wrappers, BigDecimal, String**

This part covers a few "foundation" classes that a Java backend uses every day and often gets wrong: wrapper classes and autoboxing (the cache, `==`, unboxing `null`), `BigInteger` and `BigDecimal` (huge numbers, money), and the `String` / `StringBuilder` pair. Everything here is either immutable or has a clear reason not to be, so read [part 2 on immutable objects](/en/posts/bat-bien-equals-hashcode-va-final) first. Designing relationships between classes with UML is in [part 5](/en/posts/lap-trinh-huong-doi-tuong-phan-2).

## 1. Wrapper classes

Primitives aren't objects, so they can't go where objects are required: generics (`List<int>` is illegal), `null` values, utility methods. Each primitive has a matching **wrapper class**:

| Primitive | Wrapper | | Primitive | Wrapper |
| --- | --- | --- | --- | --- |
| `byte` | `Byte` | | `float` | `Float` |
| `short` | `Short` | | `double` | `Double` |
| `int` | `Integer` | | `char` | `Character` |
| `long` | `Long` | | `boolean` | `Boolean` |

The mapping table on the slide is wrong: it has no `int` row and maps `long → Integer`. The correct pairs are `int → Integer` and `long → Long`, as in the table above.

- Wrappers are **immutable** and `final`.
- **Autoboxing / unboxing:** the compiler converts `int ↔ Integer` for you. `Integer c = a + b;` works because `a` and `b` are unboxed to `int`, added, and the result is boxed back into an `Integer`.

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

Three production traps:

:::pitfall[Wrapper `==`, `null` unboxing and boxing cost bite in production]{level=mid}
1. **`==` on wrappers (`Integer`, `Long`...):** `Integer.valueOf` caches -128 to 127. `Integer x = 127, y = 127; x == y` is `true`, but with 128 it's `false`. Always use `equals`.
2. **Unboxing `null` throws `NullPointerException`:** `Integer count = map.get("x"); int c = count;` blows up if the key is missing. `Integer` values from JPA or JSON can be `null`.
3. **Cost:** `Long sum = 0L; for (...) sum += i;` creates millions of `Long` objects. In hot loops, use primitives, `IntStream`, or a primitive-collections library.
:::

:::pitfall[`list.remove(1)` on a `List<Integer>` removes by index, not by value]{level=junior}
An overloading trap with autoboxing: with a `List<Integer>`, `list.remove(1)` removes the element **at index** 1, while `list.remove(Integer.valueOf(1))` removes **the value** 1.
:::

### The shared API of the numeric wrappers

The numeric wrappers (`Byte`, `Short`, `Integer`, `Long`, `Float`, `Double`) all extend `java.lang.Number` and implement `Comparable`, so they share a common set of methods:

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
The slide's UML of `Integer` and `Double` lists `Double.valueOf(String, int radix)` and `Double.parseDouble(String, int radix)`. Neither exists in the JDK: radix overloads only exist on the integral wrappers (`Byte`, `Short`, `Integer`, `Long`). `Double.parseDouble` accepts only decimal strings or hex floating-point strings like `"0x1p4"` (which is 16.0).
:::

:::pitfall[`new Integer(...)` is deprecated for removal: use `Integer.valueOf` or autoboxing]{level=mid}
The slide (taken from Liang's book) treats `Integer x = new Integer(2)` as equivalent to `Integer x = 2`, and `int i = new Integer(1)` as equivalent to `int i = 1`. Two corrections:

- Every wrapper constructor (`new Integer(..)`, `new Long(..)`, `new Double(..)`, `new Boolean(..)`...) has been `@Deprecated` since Java 9 and marked `forRemoval = true` since Java 16 (JEP 390). New code uses `Integer.valueOf(..)` or autoboxing, which reuse cached objects for -128 to 127.
- The two forms aren't fully equivalent: `new Integer(2) == new Integer(2)` is `false` (always a new object), while `Integer.valueOf(2) == Integer.valueOf(2)` is `true` (the same cached object). Either way, always compare wrappers with `equals`.
:::

:::til[The `Integer` cache can be widened with `-XX:AutoBoxCacheMax`]{level=senior}
By default `Integer.valueOf` caches -128 to 127, which is exactly the range the JLS requires. On HotSpot, `-XX:AutoBoxCacheMax=<n>` raises the upper bound of the cache, for `Integer` only (`Long`, `Short` and `Byte` stay at -128..127). One more reason never to rely on `==` for wrappers: the result can change with a JVM flag.
:::

## 2. BigInteger and BigDecimal

A `long` tops out around 9.2 × 10¹⁸, and a `double` isn't exact. When you need huge integers or exact decimals, use:

- **`BigInteger`**: integers of arbitrary size (bounded only by memory in theory). Used in cryptography (RSA), large factorials, very large IDs.
- **`BigDecimal`**: exact decimals, made of a `BigInteger` (the unscaled value) and a `scale` (the number of digits after the decimal point). It is **the standard for money**.

Both are immutable, and arithmetic goes through methods (`add`, `subtract`, `multiply`, `divide`, `remainder`/`mod`, `pow`) rather than operators.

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
On `BigInteger`, `remainder` behaves like Java's `%` operator: the result takes the sign of the dividend, so `-7 remainder 5` is `-2`. `mod` is mathematical modulo and always returns a value in `[0, m)`: `-7 mod 5` is `3` (like `Math.floorMod(-7, 5)`). `mod` also requires a positive modulus: a negative one throws `ArithmeticException: BigInteger: modulus not positive`. When you compute a ring index or a shard number from a value that might be negative, use `mod`, not `remainder`.
:::

`BigDecimal` pitfalls that come up in senior interviews:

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

- Always build from a `String` or use `valueOf`; **never use the `double` constructor**.
- Every division needs an explicit scale and `RoundingMode` (or a `MathContext`).
- Compare values with `compareTo`. A consequence: `BigDecimal` keys in a `HashMap`/`HashSet` can surprise you, because `2.0` and `2.00` count as different keys. Normalize with `stripTrailingZeros()` first.
:::

:::tradeoff[Money: `HALF_UP` vs `HALF_EVEN`, `BigDecimal` vs `long` in the smallest unit]{level=senior}
- Money rounding rules come from the business: `HALF_UP` is everyday rounding, while `HALF_EVEN` (banker's rounding) reduces cumulative bias when aggregating many values. The matching database column is something like `NUMERIC(19, 4)`, **never `FLOAT`**.
- Storing money as `BigDecimal` is exact but slower and verbose. An alternative is storing it as a `long` in the smallest unit (cents, đồng): faster, but you handle rounding and currency yourself.
:::

Picking the right `RoundingMode` isn't enough; you also have to decide **where** to round. 10% VAT on three lines of 333,333 VND: rounding the VAT per line and adding gives 99,999 VND, rounding the VAT of the total gives 100,000 VND. The "the sum of rounded VAT lines differs from the VAT on the total" pitfall in [Airline booking: a double-entry ledger and change history](/en/posts/dat-ve-may-bay-booking-ledger-lich-su) explains why that one-dong difference makes reconciliation fail every day, and how to settle on a single rounding rule.

## 3. String, StringBuilder (and StringBuffer)

**`String` is immutable.** Every method that "modifies" a string (`concat`, `replace`, `toUpperCase`, `substring`...) returns a **new string** and leaves the original untouched. The reasons behind that design:

- **The string pool:** identical literals share a single object to save memory, which is only safe if strings can't change.
- **Security:** file paths, URLs and class names can't be altered after they've been passed around.
- **Thread safety** and a **cached hash**, which make strings excellent `HashMap` keys.

```java
String s1 = "hi";
String s2 = "hi";                 // same pooled object as s1
String s3 = new String("hi");     // a new object on the heap
s1 == s2;          // true
s1 == s3;          // false
s1.equals(s3);     // true: always compare strings with equals
s1 == s3.intern(); // true: intern() returns the pooled copy
```

**`StringBuilder`** is a **mutable** string: `append`, `insert`, `delete`, `deleteCharAt`, `replace`, `reverse` and `setCharAt` modify an internal character array in place, which grows automatically.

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

**When do you need `StringBuilder`?** Concatenating with `+` in a single expression is fine; the compiler already optimizes it (since Java 9 via `invokedynamic` and `StringConcatFactory`). Concatenating **in a loop**, however, creates a new `String` and copies all the old content on every iteration, which is O(n²):

```java
String csv = "";
for (String id : ids) csv += id + ",";         // O(n²): n intermediate strings

StringBuilder sb = new StringBuilder(ids.size() * 8);
for (String id : ids) sb.append(id).append(','); // O(n)

String joined = String.join(",", ids);           // the cleanest option for this case
```
:::

:::til[Compact strings (Java 9) and a heap-resident string pool]{level=mid}
A few `String` internals: since Java 9, *compact strings* store Latin-1-only strings with one byte per character instead of two, which noticeably shrinks the heap. The string pool lives on the heap (since Java 7), so it's garbage-collected like everything else. Methods worth knowing: `isBlank`, `strip`, `repeat`, `lines` (Java 11), text blocks `"""` (Java 15), and `formatted` (Java 15).
:::

## Exercises

All solutions were run on JDK 21.

### 1. Write code using methods of the wrapper, String, StringBuilder, BigInteger and BigDecimal classes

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

## Interview questions

### Junior

:::interview[What is a wrapper class? What is autoboxing?]{level=junior}
A wrapper is a class that wraps a primitive (`Integer` wraps `int`...) so it can be used where an object is required, such as generics or `null` values. Autoboxing/unboxing is the compiler converting between primitives and wrappers automatically, using `valueOf()` and `intValue()` behind the scenes.
:::

:::interview[Why is String immutable?]{level=junior}
So strings can be shared safely in the string pool, so sensitive parameters (paths, URLs, class names) can't be tampered with, for thread safety, and so the hash can be cached, which makes strings great `HashMap` keys.
:::

### Mid

:::interview[String vs StringBuilder vs StringBuffer: when do you use each?]{level=mid}
`String` is immutable. `StringBuilder` is mutable, not thread-safe, and fast. `StringBuffer` is mutable and thread-safe via `synchronized`, so it's slower and rarely needed. Use `StringBuilder` (or `String.join`, `Collectors.joining`) when building strings in loops, and plain `+` for one-off expressions, which the compiler already optimizes.
:::

:::interview[What does `Integer a = 1000, b = 1000; a == b` return? What about `int c = mapOfInteger.get("missing");`?]{level=mid}
The first is `false`, because 1000 is outside the -128..127 cache, so they're different objects. The second throws a `NullPointerException` from unboxing `null`.
:::

:::interview[Why not use `double` for money, and how do you use `BigDecimal` correctly?]{level=mid}
`double` is binary and can't represent 0.1 exactly, so errors accumulate. With `BigDecimal`: build from a `String` or `valueOf`, give every division an explicit scale and `RoundingMode`, compare with `compareTo` (because `equals` also compares scale), agree on rounding rules with the business, and use `NUMERIC`/`DECIMAL` columns in the database.
:::

:::interview[How do `new Integer(5)` and `Integer.valueOf(5)` differ? Why were the wrapper constructors deprecated?]{level=mid}
`new Integer(5)` always creates a new object; `Integer.valueOf(5)` returns a cached instance (-128 to 127), which saves memory and makes `==` between two calls `true`. The constructors were deprecated in Java 9 and marked for removal in Java 16, because they force a fresh object every time, which defeats caching and blocks turning wrappers into value classes (Project Valhalla), where object identity no longer means anything. Use `valueOf`, `parseInt` or autoboxing.
:::

:::interview[How do `BigInteger.remainder` and `BigInteger.mod` differ?]{level=mid}
`remainder` takes the sign of the dividend, like `%`: `-7 remainder 5 = -2`. `mod` always returns a non-negative value in `[0, m)`: `-7 mod 5 = 3`, and it throws `ArithmeticException` if the modulus isn't positive. When you need both quotient and remainder, use `divideAndRemainder`, which divides only once.
:::

### Senior

:::interview[What goes wrong when you use `BigDecimal` as a HashMap or HashSet key?]{level=senior}
`equals`/`hashCode` include the scale, so `2.0` and `2.00` are different keys, yet `compareTo` treats them as equal. A `TreeMap` uses `compareTo` and merges them; a `HashMap` doesn't. Normalize with `stripTrailingZeros()` or a fixed `setScale` before using values as keys, or use a `TreeMap`.
:::

:::interview[You're building a CSV export with several million rows. What do you watch out for in terms of performance and memory?]{level=senior}
No `+=` in loops (O(n²)). Even a single `StringBuilder` for the whole file can hold hundreds of MB on the heap. Stream rows straight to a `BufferedWriter` or the response output stream one line at a time, pre-size each row's `StringBuilder`, escape CSV special characters, and specify UTF-8. Over HTTP, use a streaming response so you neither pin memory nor hit timeouts.
:::

## Useful phrases for interviews

- "For money, I use `BigDecimal` **built from strings**, with an **explicit rounding mode**, and I compare with `compareTo`."
- "Comparing `Integer`s with `==` only works **by accident** inside the cache range, so I always use `equals`."
- "Strings are **immutable**, so concatenating in a loop is quadratic; I'd use a `StringBuilder` or `String.join`."
- "The wrapper constructors are **deprecated for removal**, so I use `valueOf` or plain autoboxing."
- "A narrowing conversion like `byteValue()` **silently truncates**, so I validate the range first."
- "`Double.MIN_VALUE` is the **smallest positive** double, not the most negative one."
- "`BigInteger.mod` is **never negative**, so I use it for shard or ring indexes."
- "For an export of millions of rows, I'd **stream line by line** instead of building one giant string."

---

Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words. The slides' reference book is Y. Daniel Liang, *Introduction to Java Programming and Data Structures* (11th edition); many of their diagrams come from it.
