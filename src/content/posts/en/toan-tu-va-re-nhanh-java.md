---
title: "Java basics: operators, branching and why the machine doesn't compute like paper"
description: "Why machine arithmetic overflows, drops the fraction in division and makes `==` compare identity; how to choose between if, switch and polymorphism; how to review arithmetic and branching in AI-written code. With bits, two's complement, switch expressions and pattern matching."
date: 2026-11-17
area: java-core
level: junior
kind: concept
series: backend-fundamentals
tags: [operators, short-circuit, switch-expression, pattern-matching, conditionals]
---

> **Java basics** series: [1. JVM and JDK](/en/posts/java-co-ban) · [2. Hello World and the three kinds of errors](/en/posts/hello-world-va-ba-loai-loi-java) · [3. Variables and types](/en/posts/bien-va-kieu-du-lieu-java) · **4. Operators and branching** · [5. Loops and methods](/en/posts/java-co-ban-phan-2) · [6. Arrays and strings](/en/posts/mang-va-chuoi-java)

:::summary
```mermaid
flowchart LR
  P["Numbers on paper"] --> M["Numbers in the machine:<br/>32 or 64 bits, references"]
  M --> O["Overflow wraps around"]
  M --> D["Integer division drops the fraction"]
  M --> E["== compares object identity"]
```

- Machine integers have a fixed width: an `int` is 32 bits, and `Integer.MAX_VALUE + 1` wraps to `MIN_VALUE` without any error.
- Integer division truncates toward zero, `%` takes the dividend's sign (`-7 % 2 == -1`); use `Math.floorMod` for non-negative.
- `==` on objects asks "same object?": `Integer` 128 `==` 128 is `false`; compare values with `equals`.
- `&&`, `||` short-circuit; `a++` yields the old value, `x = x++` leaves `x` unchanged, `count++` is not atomic.
- `if` for any condition, switch expressions for a closed set of values; a branch chain on "kind" that keeps growing calls for polymorphism.

**Read on if:** you've seen a negative number where none should be possible, or you're about to review AI-written code with `%`, `==` or `switch`.
:::

::::sheet
### Integer division and remainder
Operators work on concrete types, not numbers on paper. Integer division **truncates toward zero**; `%` takes the dividend's sign.

```java
17 / 5;                 // 3
-17 / 5;                // -3, truncated toward zero
-17 % 5;                // -2, sign of the dividend
Math.floorMod(-17, 5);  // 3, non-negative remainder
```

### Comparison and short-circuiting
`==` on objects compares **addresses**, not content. `&&`/`||` **short-circuit**: the right side runs only when needed.

- `Integer` 127 `==` 127 is `true` thanks to the cache
- `Integer` 128 `==` 128 is `false`
- Compare wrappers and `String` with `equals`
- `user != null && user.isActive()` is safe

### Increment and overflow
`a++` returns the old value, `++a` the new one. An `int` is 32 bits in **two's complement**; overflow wraps around silently.

| Expression | Result |
| --- | --- |
| `x = x++` | `x` unchanged |
| `Integer.MAX_VALUE + 1` | `MIN_VALUE` |
| `~5` | `-6`, since `~x == -x - 1` |

### if, ternary or switch
`if` handles any condition, including ranges. A **switch expression** (Java 14+) matches concrete values, never falls through, and the compiler checks coverage.

```mermaid
flowchart TD
  A{"Branch on what?"} -->|"Range, condition"| B["if / else if"]
  A -->|"Concrete value"| C["switch expression"]
  A -->|"Type, Java 21"| D["pattern switch"]
  A -->|"Kind, keeps growing"| E["Polymorphism"]
```

### Modern switch
Arrows need no `break` and yield a value; Java 21 switches on types with `when` guards.

```java
String name = switch (day) {
  case 1 -> "Sunday";
  case 2, 3, 4, 5, 6, 7 -> "Day " + day;
  default -> throw new IllegalArgumentException();
};
```

### Remember
- `%` takes the dividend's sign; use `floorMod` for non-negative.
- `s += 1` casts implicitly; `s = s + 1` on a `short` fails.
- `long`, `double`, `boolean` can't be used in a classic switch.
- A branch chain on "kind" keeps growing: switch to polymorphism.
### Interview points
- `Integer a = 128, b = 128; a == b`? → `false`, outside the -128..127 cache.
- Is `count++` thread-safe? → No, read-add-write; use `AtomicInteger`.
- Switch expression vs classic? → No fall-through, yields a value, checks coverage.
### Common mistakes
- Forgetting `break` in a classic switch, falling into the next case.
- `flag ? 1 : nullableInteger` unboxes `null` and throws `NullPointerException`.
- `score < 0 || score > 10` lets `NaN` through.
::::

## 1. The real problem

A "remember me for 30 days" session computes its lifetime as `30 * 24 * 60 * 60 * 1000`. The result is -1,702,967,296 ms: every session expires the moment it's created. The tests only tried 1 day (86,400,000 ms, which fits in an `int`), so they stayed green.

## 2. Why the machine doesn't compute like paper

**Key idea:** operators work on fixed-width types and on references. Results drift from mathematics in three places: overflow, integer division, and comparing identity instead of value.

```mermaid
flowchart TD
  X["Expression a op b"] --> T{"Types of a, b"}
  T -->|"int, long"| W["Fixed width:<br/>overflow wraps around"]
  T -->|"int divided by int"| D["Result is an int:<br/>fraction truncated toward 0"]
  T -->|"object"| R["== asks same box,<br/>not same contents"]
```

| Drift | In Java | Elsewhere |
| --- | --- | --- |
| **Overflow** | `int` is stored in **two's complement**; overflow wraps, nothing is thrown | Go and C# wrap too; Rust debug builds panic; Python integers are unbounded |
| **Integer division, remainder** | `-7 / 2 == -3`, `-7 % 2 == -1` | Go, C#, JavaScript match Java; Python floors: `-7 % 2 == 1` |
| **Identity vs value** | `==` on objects compares addresses | JavaScript `{} === {}` is `false`; Python has `is` and `==`; SQL `NULL = NULL` is not `true` |

Two more: `&&` skips its right side once the left side decides, and `a++` yields the value before the increment. And under IEEE 754, every comparison with `NaN` is `false`, in every language.

## 3. Mental model

**Key idea:** before a calculation, ask "does it fit the type, can it go negative, am I comparing value or identity". Before a branch, ask "is the set of cases closed, and who adds new ones".

For calculations:

- Can exceed 2.1 billion (VND amounts, milliseconds): use `long`; if overflow must be an error, use `Math.addExact`, `Math.multiplyExact`.
- An operand can be negative and the result is an index (shard, bucket): `Math.floorMod`.
- Comparing objects: `equals` or `Objects.equals`; `==` only for primitives and enums.
- Range checks on floating point: write the positive form and negate the whole thing, so `NaN` is caught.

For branching:

| Approach | Use when | Don't use when |
| --- | --- | --- |
| `if / else if`, guard clauses | ranges, compound conditions | matching one variable against many constants |
| Switch expression | a closed set of values, and you want the compiler to check coverage | range conditions like `score >= 8` |
| Pattern switch (Java 21) | branching on type, with `when` | an open set of types that other modules add |
| Polymorphism, `Map<Key, Handler>` | a chain on "kind" that keeps growing | 2–3 simple branches that rarely change |

## 4. In Java

**Key idea:** a few standard calls stop most of the traps; operator tables, bits, two's complement and the classic switch are in the folds.

```java
long ttlMs = 30L * 24 * 60 * 60 * 1000;        // 2,592,000,000: L on the first operand
int total = Math.addExact(a, b);                // throws ArithmeticException on overflow
int shard = Math.floorMod(key.hashCode(), 10);  // always 0..9, even for a negative hash
boolean same = Objects.equals(ownerId, userId); // Long, Integer, String: never ==
if (!(score >= 0 && score <= 10)) return INVALID; // also catches NaN

String label = switch (status) {                // Java 14+: no fall-through, yields a value
    case PAID -> "Paid";
    case SHIPPED, DELIVERED -> "Shipped or delivered";
    case CANCELLED -> "Cancelled";
};                                              // enum: a missing constant is a compile error

String kind = switch (obj) {                    // Java 21: switch on type
    case Integer i when i > 100 -> "big number " + i;
    case String s -> "string of length " + s.length();
    case null, default -> "other";
};
```

Interview puzzles aim right here: `x = x++`, `Integer`s compared with `==`, `short s = s + 1`, a ternary that throws `NullPointerException`. A classic switch still can't take `long`, `float`, `double` or `boolean`; switching on primitives with patterns is still a preview in JDK 27 (September 2026, JEP 532) and needs `--enable-preview`.

Other languages: Go doesn't report overflow (check with `math/bits`); C# has `checked` blocks; Node.js uses `BigInt` beyond 2^53 and compares with `===`. Read first: [variables and data types](/en/posts/bien-va-kieu-du-lieu-java); next: [loops and methods](/en/posts/java-co-ban-phan-2).

::::deep[Arithmetic, assignment, comparison and logic: full examples]

```java
int a = 17, b = 5;
a + b;   // 22
a - b;   // 12
a * b;   // 85
a / b;   // 3   (integer division)
a % b;   // 2   (remainder)
-17 / 5; // -3  (truncates toward zero)
-17 % 5; // -2  (the remainder takes the sign of the dividend)
Math.floorMod(-17, 5); // 3, handy for circular indexes and hash buckets

int x = 10;
x += 3;  // x = x + 3  -> 13
x -= 1;  // 12
x *= 2;  // 24
x /= 5;  // 4
x %= 3;  // 1
```

Compound assignment (`+=`, `*=`…) hides a cast: `short s = 1; s += 5;` compiles, `s = s + 5;` doesn't, because `s + 5` is an `int`.

**Comparison and logic**

`&&`/`||` **short-circuit**: `&&` skips the right side when the left is `false`, `||` when the left is `true`.

```java
int score = 72;
boolean passed = score >= 50;                 // true
boolean excellent = score >= 90 && passed;    // false
boolean retry = !passed || score < 75;        // true

// Short-circuiting protects you from a NullPointerException:
if (user != null && user.isActive()) { ... }
```

:::pitfall[`==` on `Integer` only works inside the -128..127 cache]{level=junior}
For objects, `==` compares *addresses*, `equals()` compares *contents*:

```java
Integer x = 127, y = 127;
x == y;          // true: the Integer cache holds -128 to 127
Integer m = 128, n = 128;
m == n;          // false: two different objects
m.equals(n);     // true
```
:::

**Promotion and the comparison/logic operator table**

In arithmetic, `byte`, `short` and `char` are always promoted to `int` first.

| Operator | Meaning |
| --- | --- |
| `==`, `!=` | equal, not equal |
| `>`, `>=`, `<`, `<=` | greater, greater or equal, less, less or equal |
| `&&` | AND, **short-circuits**: if the left side is `false`, the right side is never evaluated |
| `\|\|` | OR, short-circuits: if the left side is `true`, the right side is never evaluated |
| `!` | NOT |
::::

::::deep[Increment and decrement: prefix vs postfix]
| Expression (start with `a = 5`) | Order of operations | Result |
| --- | --- | --- |
| `b = a++` | assign `b = a` first, then increment `a` | `b = 5`, `a = 6` |
| `b = ++a` | increment `a` first, then assign | `a = 6`, `b = 6` |
| `b = a--` | assign first, then decrement | `b = 5`, `a = 4` |
| `b = --a` | decrement first, then assign | `a = 4`, `b = 4` |

After `int x = 5; x = x++;`, `x` is still `5`: the old value is taken, `x` becomes 6, then the old value is written back.

:::pitfall[`i++` is not atomic]{level=mid}
Read, add, write are three steps, so concurrent `count++` loses increments; use `AtomicInteger`/`LongAdder` or a lock.
:::

**`a++` on its own and the `g = f--` misconception**

- On their own (`a++;` or `++a;`), both forms do the same thing.
- The example `g = f--` is often annotated as "f = f - 1; g = f". It is really `g = f;` followed by `f = f - 1` (the printed output is `g : 2, f : 1`).
- Atomic: done in one indivisible step, with no other thread able to cut in.
::::

::::deep[Bits, bytes and base conversion]
| Conversion | How | Example |
| --- | --- | --- |
| Binary → decimal | Multiply each bit by the power of two for its position (from the right, starting at 0) and add | `1101₂ = 8 + 4 + 0 + 1 = 13` |
| Decimal → binary | Keep dividing by 2, read the remainders bottom-up | `13 → 6 r1 → 3 r0 → 1 r1 → 0 r1` gives `1101` |

1 byte = 8 bits (`b` is bit, `B` is byte); 1 KB = 1000 B but 1 KiB = 1024 B, and RAM and `-Xmx512m` use powers of 1024.

:::pitfall[`Integer.MAX_VALUE + 1` wraps to `MIN_VALUE` silently]{level=junior}
Negatives use **two's complement** (flip the bits, add 1), so `Integer.MAX_VALUE + 1 == Integer.MIN_VALUE`: overflow wraps instead of throwing.
:::

**Units and more base conversions: 1101₂, 1010₂, 11011011₂ and 47**

A 100 Mbps link moves 100 megabits per second, roughly 12.5 MB per second. 1 KB = 1000 B is the SI prefix, 1 KiB the binary prefix; knowing only 1 KB = 1000 B is half the story.

With every power written out: `1101₂ = 1·2³ + 1·2² + 0·2¹ + 1·2⁰ = 8 + 4 + 0 + 1 = 13`.

Quick quiz, what is `1010₂`? `0·2⁰ + 1·2¹ + 0·2² + 1·2³ = 0 + 2 + 0 + 8 = 10`. A longer one: `11011011₂ = 128 + 64 + 16 + 8 + 2 + 1 = 219` (the zero bits, worth 32 and 4, are skipped).

For 47: `47 → 23 r1 → 11 r1 → 5 r1 → 2 r1 → 1 r0 → 0 r1`, read bottom-up: `101111₂`. Check: `32 + 8 + 4 + 2 + 1 = 47`.
::::

::::deep[Ternary, `instanceof`, bitwise operators and precedence]
```java
String label = stock > 0 ? "In stock" : "Sold out";

Object o = "hello";
if (o instanceof String s && s.length() > 3) {   // pattern matching, Java 16+
    System.out.println(s.toUpperCase());
}

int flags = 0b0101;
flags & 0b0100;   // AND: test a bit
flags | 0b0010;   // OR: set a bit
flags ^ 0b0001;   // XOR: toggle a bit
~flags;           // NOT
1 << 10;          // 1024; shifting left multiplies by 2^n
-16 >> 2;         // -4; arithmetic shift keeps the sign
-16 >>> 28;       // 15; logical shift fills with zeros
```

Bit by bit in the same position: `&` gives 1 when both are 1, `|` when at least one is, `^` when they differ. With `5 = 0101`, `3 = 0011`: `5 & 3 = 1`, `5 | 3 = 7`, `5 ^ 3 = 6`, `5 << 2 = 20`, `5 >> 2 = 1`, `~5 = -6`.

Used in permission bitmasks, feature flags, hashing (`HashMap` spreads hashes with `h ^ (h >>> 16)`) and the power-of-two check `(n & (n - 1)) == 0`.

:::pitfall[`~5` is `-6` because an `int` has 32 bits, not 4]{level=junior}
`~5` also flips the 28 leading zeros, giving a negative number; the general rule is `~x == -x - 1`.
:::

**Working it out with a = 5, b = 3: truth table, shifts and `~5`**

In binary (showing only the last 4 bits; the rest are 0): `5 = 0101`, `3 = 0011`. The truth table:

| bit x | bit y | `x & y` | `x \| y` | `x ^ y` |
| --- | --- | --- | --- | --- |
| 0 | 0 | 0 | 0 | 0 |
| 0 | 1 | 0 | 1 | 1 |
| 1 | 0 | 0 | 1 | 1 |
| 1 | 1 | 1 | 1 | 0 |

```text
  0101 (5)      0101 (5)      0101 (5)
& 0011 (3)    | 0011 (3)    ^ 0011 (3)
  ----          ----          ----
  0001 = 1      0111 = 7      0110 = 6
```

- `5 << 2`: shift left by 2, `0101` becomes `010100` = 20, i.e. `5 · 2²`.
- `5 >> 2`: shift right by 2, `0101` becomes `0001` = 1, i.e. `5 / 2²` rounded down. The vacated bits on the left are filled with the **sign bit**: zeros for positive numbers, ones for negative ones, so `-20 >> 2 == -5`. `>>>` always fills with zeros.
- `~5 == -6`: it is often written as `~0101 = 1010` and labelled -6, which makes it look as if `1010` were -6. Actually `~5` is `11111111 11111111 11111111 11111010`. The top bit is 1, so in two's complement it's negative; flip the bits and add 1 to read its value: `0…0101 + 1 = 6`, so the result is -6.

Examples of the rule `~x == -x - 1`: `~0 == -1`, `~-1 == 0`. Check it with `Integer.toBinaryString(~5)`. The JDK gives you `Integer.toBinaryString`, `Integer.parseInt("1101", 2)` and `Integer.toHexString`.

**Precedence (simplified)**

`()` > postfix `a++` > prefix `++a`, `!`, casts > `* / %` > `+ -` > `<< >>` > `< > instanceof` > `== !=` > `&` > `^` > `|` > `&&` > `||` > `?:` > `=`, `+=`...

When in doubt, add parentheses. `"" + 1 + 2` is `"12"` but `1 + 2 + ""` is `"3"`, because `+` goes left to right.
::::

::::deep[if, guard clauses and the ternary]

```java
static String classify(int temperature) {
    if (temperature < 0) {
        return "Freezing";
    } else if (temperature < 25) {
        return "Mild";
    } else {
        return "Hot";
    }
}
```

Checked top to bottom, **only one branch** runs. Prefer *guard clauses*: on invalid input, `return`/`throw` at the top so nothing gets nested.

```java
static BigDecimal discount(Order order) {
    if (order == null) throw new IllegalArgumentException("order is required");
    if (!order.isPaid()) return BigDecimal.ZERO;
    // the main logic is not nested inside any if
    return order.total().multiply(new BigDecimal("0.05"));
}
```

**The ternary operator**

A short choice between two values; don't nest ternaries.

:::pitfall[A ternary mixing `int` and `Integer` can throw `NullPointerException`]{level=mid}
`Integer v = flag ? 1 : nullableInteger;` is unboxed to `int` first, and a `null` throws.
:::
::::

::::deep[Classic switch, switch expressions, pattern switch and versions]
Classic: every case needs a `break`; forget one and execution *falls through* into the next case.

```java
int month = 4;
int days;
switch (month) {
    case 2:
        days = 28;
        break;
    case 4: case 6: case 9: case 11:   // group cases that share the same handling
        days = 30;
        break;
    default:
        days = 31;
}
```

**Switch expressions (Java 14+)** use arrows, never fall through and produce a value; over enums or sealed types, the compiler forces you to cover every case.

```java
String dayName = switch (day) {
    case 1 -> "Sunday";
    case 2, 3, 4, 5, 6, 7 -> "Weekday " + day;
    default -> throw new IllegalArgumentException("Invalid day: " + day);
};
```

:::til[Pattern matching for switch (Java 21)]{level=mid}
Switch on types, with `when` guards:

```java
static String describe(Object o) {
    return switch (o) {
        case null -> "null";
        case Integer i when i > 100 -> "big number " + i;
        case Integer i -> "number " + i;
        case String s -> "string of length " + s.length();
        default -> "something else";
    };
}
```
:::

You can switch on `byte`, `short`, `char`, `int` (and wrappers), `String`, enums, and since Java 21 any reference type with patterns. `long`, `float`, `double` and `boolean` **can't** be used in a classic switch.

:::tradeoff[`if`/`else if` vs `switch`]{level=junior}
| | if / else if | switch |
| --- | --- | --- |
| Condition | Any boolean expression, including ranges | Matches specific values (or patterns in Java 21) |
| Types | Anything | Restricted as above |
| Branches executed | Exactly one | One, or several if you forget `break` (classic form) |
| Exhaustiveness check | No | Yes, for switch expressions over enums/sealed types |

An `if`/`switch` chain on some "kind" that keeps growing calls for **polymorphism** ([OOP](/en/posts/lap-trinh-huong-doi-tuong)) or a `Map<Key, Handler>`.
:::

**Versions, sealed types and case labels**

- Java 12–13 only had switch expressions as a preview, so material saying "since Java 12" is slightly off.
- Sealed types: types that allow only a fixed list of subclasses.
- Combining a pattern switch with sealed interfaces and record patterns (no `default`, and a new subtype is a compile error wherever it isn't handled) is in the [Java 17, 21 and 25 post](/en/posts/java-17-21-record-sealed-pattern-matching).
- `case` labels must be compile-time constants.
- "var" sometimes shows up in lists of types, but `var` is not a type; it is only a variable whose type is inferred as one of the types above.
::::


::::deep[References]
Checked November 2026:

- [JEP 361: Switch Expressions](https://openjdk.org/jeps/361): final in Java 14, preview in 12 and 13.
- [JEP 394: Pattern Matching for instanceof](https://openjdk.org/jeps/394): Java 16.
- [JEP 441: Pattern Matching for switch](https://openjdk.org/jeps/441): Java 21, including `case null` and qualified enum constant names in `case`; [JEP 433](https://openjdk.org/jeps/433) changed the error for an enum switch meeting an unknown constant to `MatchException`.
- [JDK 27](https://openjdk.org/projects/jdk/27/): GA on 15 September 2026, primitive patterns still in their fifth preview ([JEP 532](https://openjdk.org/jeps/532)).
- [JLS §5.1.7 Boxing Conversion](https://docs.oracle.com/javase/specs/jls/se25/html/jls-5.html#jls-5.1.7): guarantees the -128..127 cache; [`Integer.valueOf`](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Integer.html#valueOf(int)) may cache more.
- [`Math`](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Math.html): `addExact`, `floorMod`, and `abs(Integer.MIN_VALUE)` returning itself (a negative number).
- [Error Prone `BoxedPrimitiveEquality`](https://errorprone.info/bugpattern/BoxedPrimitiveEquality).
::::

## 5. Working with AI

**Key idea:** AI gets the syntax right but often picks the wrong type and misses boundary values; your job is to name the boundaries and read every `==`, `%` and `default`.

**Hand to the AI:** generating boundary-value tests (`0`, `-1`, `Integer.MIN_VALUE`, `Integer.MAX_VALUE`, `127` and `128`, `NaN`, `null`), turning an `if` chain into a switch expression, explaining an odd bit trick.

**Check yourself in AI-written code:**

- [ ] Multiplications and running sums that can exceed 2.1 billion use `long` (an `L` on the first operand) or `Math.*Exact`.
- [ ] No `%` on a possibly negative value when the result is an index; no `Math.abs(x) % n`.
- [ ] No `==` between `Integer`, `Long`, `String`; turn on Error Prone's `BoxedPrimitiveEquality` or an IDE inspection in CI.
- [ ] A switch over the service's own enum has no `default`.
- [ ] Floating-point range checks catch `NaN`.
- [ ] Ternaries don't mix `int` with a possibly `null` `Integer`; floating division is `(double) a / b`, not `(double) (a / b)`.

**Sample prompt:**

```text
Write JUnit 5 tests for the method below, focused only on boundary values:
0, -1, Integer.MIN_VALUE, Integer.MAX_VALUE, 127 and 128 (if wrappers are involved), NaN (if floating point), null.
For every +, *, %, == in the method: say whether it can overflow, go negative or compare identity, and which test proves it.
Don't change the method; just list the bugs with a failing test each.
```

## 6. Exercises for the AI era

**Key idea:** find the boundary the AI missed, choose how to branch, read an incident.

### Exercise 1: Review the shard picker an AI wrote

The AI says: "Always returns a non-negative index; tried 1 million UUIDs, no negatives." The system has 10 shards. Find the input that breaks it, write a test that proves it, and fix it without moving any existing key.

```java
static int shardFor(String key, int shards) {
    return Math.abs(key.hashCode()) % shards;
}
```

::::deep[Solution to Exercise 1: `Math.abs(Integer.MIN_VALUE)` is still negative]
`Math.abs(Integer.MIN_VALUE)` returns `Integer.MIN_VALUE` itself, because +2,147,483,648 doesn't fit in an `int`. The string `"polygenelubricants"` has a `hashCode()` of exactly `Integer.MIN_VALUE`, so `shardFor("polygenelubricants", 10)` returns `-8` and `shards[-8]` throws `ArrayIndexOutOfBoundsException`. I re-ran it on JDK 21: exactly that.

Why the AI's test was green: the chance that a random hash equals `MIN_VALUE` is 1 in 2^32, so a million UUIDs almost certainly miss it. With 16 shards the method is even "right", because `MIN_VALUE` is divisible by 16 and gives `0`; the bug only shows when the shard count isn't a power of 2.

```java
@Test
void minValueHashStaysInRange() {
    assertEquals(Integer.MIN_VALUE, "polygenelubricants".hashCode());
    int s = shardFor("polygenelubricants", 10);
    assertTrue(s >= 0 && s < 10, "shard = " + s);
}
```

The fix: don't just switch to `Math.floorMod(h, shards)`. For a negative hash the two formulas disagree (`h = -13`: `abs` gives 3, `floorMod` gives 7). Every key with a negative hash would move to another shard and its old data would vanish. Keep the old formula for every hash and only block the one value that could never be stored:

```java
static int shardFor(String key, int shards) {
    int h = key.hashCode();
    if (h == Integer.MIN_VALUE) return 0;   // this used to throw, so no data lives here
    return Math.abs(h) % shards;
}
```

A new system should use `Math.floorMod` from day one. `Math.absExact` throws `ArithmeticException` instead of returning a negative, which suits code where you want the failure loud and early.
::::

### Exercise 2: Choose how to branch for transaction fees

Fees depend on the type `TOPUP`, `TRANSFER`, `WITHDRAW`; about one type is added per quarter. The AI offers two options: (A) a switch expression over the `TxType` enum with no `default`; (B) a `Map<TxType, FeeRule>` where each rule is a Spring bean. Choose, explain, and say what would change your choice.

::::deep[Solution to Exercise 2]
**Choose A** when each rule is a pure formula (a percentage, a minimum), there are few types, and this service owns them. Adding `TxType.REFUND` and forgetting its fee is a compile error exactly where the fix goes.

**Choose B** when a rule needs dependencies (an FX rate lookup, partner config), or other modules or teams add types. B loses the compile-time coverage check, so add a startup check: walk `TxType.values()` and refuse to start if a rule is missing.

**Choose neither** when operations change fee levels every week: fee levels are data, so keep them in a DB table and let the code hold only a few *kinds* of formula. Inside one rule, tiers by amount are range conditions, so use `if`, not `switch`.
::::

### Exercise 3: Read an incident: 403s after a refactor

After the 14:05 deploy, 403s on `GET /orders/{id}` jump from 0.1% to 38%, matching the share of requests from the mobile app. Log: `ownerId=10452 currentUserId=10452 allowed=false`. Diff: a DTO changed `long ownerId` to `Long ownerId`. The check is `order.ownerId() == principal.userId()`; the web principal returns `long`, the mobile one `Long`. Diagnose, say what you do in 15 minutes, and give the root fix.

::::deep[Solution to Exercise 3]
**Diagnosis:** the web path compares `Long` with `long`, so Java unboxes and compares values, which still works. The mobile path compares `Long` with `Long`: `==` compares two objects, which only match when the id is in the -128..127 cache. The tests used ids 1 to 50, so they stayed green.

**15 minutes:** roll back the deploy, or hotfix to `Objects.equals(order.ownerId(), principal.userId())`. This bug denies wrongly rather than allowing wrongly, so no data leaked; tell the mobile team and watch the 403 rate return to 0.1%.

**Root fix:** make `BoxedPrimitiveEquality` (Error Prone) or an equivalent inspection fail the build; keep ids as `long` in the domain and use `Long` only at the JSON layer; use ids above 127 in authorization tests.
::::

::::deep[Basic practice, group 3: problems]
All solutions were run on JDK 21.

**3.1. Declare a `String` and print it:** `String course = "Backend"; System.out.println(course);`.

**3.2. Say whether an integer is even or odd and whether it is positive or negative, one conclusion per line.**

**3.3. Print the sum, difference, product and quotient of two integers; the division needs a cast and a zero check.**

**3.4. Compare two numbers:** `Integer.compare(a, b)` returns a negative number, 0 or a positive number; then use `if/else if/else` to print "a is larger", "b is larger" or "they are equal".

**3.5. Perimeter and area of a rectangle with sides a and b:** `2 * (a + b)` and `a * b`. Validate `a > 0 && b > 0` first.

**3.6. Can three real numbers form a triangle (print YES/NO)?**

**3.7. Convert decimal ↔ binary**, using the "divide by 2, keep the remainder" and "multiply by 2, add the bit" algorithms from the "Bits, bytes and binary" section above.
::::

::::deep[Solutions for group 3: 3.2, 3.3, 3.6, 3.7]
**3.2.**

```java
static String describeNumber(int n) {
    String parity = n % 2 == 0 ? "even" : "odd";    // use n % 2 != 0 for odd; n % 2 == 1 fails for negatives
    String sign = n > 0 ? "positive" : n < 0 ? "negative" : "zero";
    return parity + "\n" + sign;
}
```

The trap: `-7 % 2 == -1`, not `1`, so checking `n % 2 == 1` breaks for negative numbers.

**3.3.**

```java
static void arithmetic(int a, int b) {
    System.out.println("Sum: " + ((long) a + b));          // widen to long to avoid overflow
    System.out.println("Difference: " + ((long) a - b));
    System.out.println("Product: " + ((long) a * b));
    if (b == 0) {
        System.out.println("Cannot divide by zero");
    } else {
        System.out.println("Quotient: " + (double) a / b);  // cast before dividing
    }
}
```

`(double) a / b` is not the same as `(double) (a / b)`. The second form divides as integers first and only then casts, so the fraction is already gone.

**3.6.**

```java
static boolean isTriangle(double a, double b, double c) {
    return a > 0 && b > 0 && c > 0 && a + b > c && a + c > b && b + c > a;
}
System.out.println(isTriangle(3, 4, 5) ? "YES" : "NO");
```

**3.7.**

```java
static String toBinary(int n) {
    if (n == 0) return "0";
    StringBuilder sb = new StringBuilder();
    while (n > 0) { sb.append(n % 2); n /= 2; }
    return sb.reverse().toString();
}

static int fromBinary(String bits) {
    int result = 0;
    for (char c : bits.toCharArray()) {
        if (c != '0' && c != '1') throw new IllegalArgumentException("Not a binary digit: " + c);
        result = result * 2 + (c - '0');
    }
    return result;
}
```
::::

::::deep[Basic practice, group 4: problems]
**4.1. Grade a student from their average score (out of 10).** 9 and above is Excellent, from 8 Very good, from 6.5 Good, from 5 Average, below 5 Weak, and anything outside [0, 10] is invalid.

**4.2. Read a number from 1 to 7 and print the day of the week (1 is Monday); outside that range, print `Invalid day number!`.**
::::

::::deep[Solutions for group 4: 4.1 and 4.2]
**4.1.**

```java
static String grade(double score) {
    if (!(score >= 0 && score <= 10)) return "Invalid";   // catches NaN too
    if (score >= 9) return "Excellent";
    if (score >= 8) return "Very good";
    if (score >= 6.5) return "Good";
    if (score >= 5) return "Average";
    return "Weak";
}
// 9.0 -> Excellent, 8.99 -> Very good, 4.9 -> Weak, 11 -> Invalid
```

The original table lists ranges such as "8.0 – 9.0" and "9.0 – 10.0", so it's unclear where exactly 9.0 belongs. When you code the conditions, always settle each range as **half-open** (`[8, 9)`); checking from the top down, each `if` then needs only a lower bound.

:::pitfall[`score < 0 || score > 10` lets `NaN` through]{level=junior}
Every comparison with `NaN` is `false`, so `Double.NaN < 0 || Double.NaN > 10` is `false` and `NaN` passes the "out of range" check. If `grade` checked its input that way, `NaN` would slip past every `if` and come out as "Weak".

Write the condition in its positive form and negate the whole thing, `!(score >= 0 && score <= 10)`, and `NaN` is rejected. `NaN` does show up in practice, for example as `0.0 / 0` when averaging an empty list.
:::

**4.2.**

```java
static String dayName(int day) {
    return switch (day) {
        case 1 -> "Monday";
        case 2 -> "Tuesday";
        case 3 -> "Wednesday";
        case 4 -> "Thursday";
        case 5 -> "Friday";
        case 6 -> "Saturday";
        case 7 -> "Sunday";
        default -> "Invalid day number!";
    };
}
```

In real code, use `java.time.DayOfWeek.of(day)`: it follows the same ISO-8601 convention (1 = Monday) and throws `DateTimeException` when out of range, so you don't maintain the table yourself.
::::


## Remember

- [ ] Can you spot overflow when multiplying time or money, and fix it with `long` or `Math.multiplyExact`?
- [ ] Can you explain why `-7 % 2 == -1`, and when you need `Math.floorMod`?
- [ ] Can you explain why `Integer` 127 compared with `==` gives `true` but 128 gives `false`?
- [ ] Can you compute `5 & 3`, `5 >> 2` and `~5` by hand, and say why `~5` is negative?
- [ ] Do you know why `count++` is unsafe across threads and what to use instead?
- [ ] Do you know why `s += 1` compiles but `s = s + 1` on a `short` doesn't?
- [ ] Do you know when to use `if`, when a switch expression, and when to move to polymorphism?
- [ ] Reviewing AI code: can you name the boundary values and ask for a failing test for each `+`, `*`, `%`, `==`?

## Useful phrases for interviews

- "For objects, `==` checks **identity** while `equals` checks **logical equality**, which is why comparing `Integer`s with `==` breaks above 127."
- "I prefer **guard clauses** over deeply nested conditionals; they keep the happy path flat and readable."
- "With **switch expressions over sealed types**, the compiler tells me when I've forgotten a case."
- "`count++` isn't atomic; under concurrency I'd use an `AtomicInteger` or a `LongAdder`."
- "I'd use **short-circuit evaluation** here so the null check guards the method call."
- "The **remainder** takes the sign of the dividend, so for a circular index I use `Math.floorMod`."
- "**Compound assignment** hides an implicit narrowing cast, which is why `s += 1` compiles but `s = s + 1` doesn't."
- "With **pattern matching for switch**, I branch on the type and bind the variable in one step."
- "Looking at the **truth table**, XOR is 1 only when the two bits differ, which is why it's handy for toggling flags."
- "`>>` is an **arithmetic shift** that copies the **sign bit**, while `>>>` always shifts in zeros."

For further reading, *Introduction to Java Programming and Data Structures* by Y. Daniel Liang (11th edition) is a good book.
