---
title: "Java basics: operators, branching and why the machine doesn't compute like paper"
description: "Why machine arithmetic overflows, drops the fraction in division and makes `==` compare identity; how to choose between if, switch and polymorphism; how to review arithmetic and branching in AI-written code. With bits, two's complement, switch expressions and pattern matching."
date: 2026-11-17
area: java-core
level: junior
access: free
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
  M --> D["Integer division truncates"]
  M --> E["== compares object identity"]
```

- Machine integers have fixed width: `Integer.MAX_VALUE + 1` wraps to `MIN_VALUE`, **with no error**.
- Integer division truncates toward 0, and `%` takes the dividend's sign (`-7 % 2 == -1`); for non-negative results use `Math.floorMod`.
- `==` on objects asks "the same object?": `Integer` 128 `==` 128 is `false`; compare values with `equals`.
- `&&` and `||` short-circuit; `a++` returns the old value, `x = x++` leaves `x` unchanged, `count++` isn't atomic.
- `if` for arbitrary conditions, a **switch expression** for closed value sets; an ever-growing branch by "type" calls for polymorphism.

**Read on if:** you have seen a negative number where none was possible, or are about to review code with `%`, `==` or `switch`.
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

## 1. The problem

A "remember me for 30 days" session computes its expiry as `30 * 24 * 60 * 60 * 1000`. The result is **-1,702,967,296 ms**: every session expires the moment it's created. Tests only tried 1 day (86,400,000 ms, which fits in an `int`), so they stayed green.

## 2. Key idea

Operators work on fixed-width types and on references. Results diverge from math in three places.

| Divergence | In Java | Elsewhere |
| --- | --- | --- |
| **Overflow** | `int` is two's complement; overflow wraps, nothing is thrown | Go and C# wrap too; Python has no limit |
| **Integer division, remainder** | `-7 / 2 == -3`, `-7 % 2 == -1` | Python floors: `-7 % 2 == 1` |
| **Identity vs value** | `==` on objects compares addresses; `Integer` only caches -128..127 | JavaScript `{} === {}` is `false`; SQL `NULL = NULL` isn't `true` |

Also: every comparison with `NaN` is `false`, so `score < 0 || score > 10` lets `NaN` through. Write the positive form and negate the whole thing: `!(score >= 0 && score <= 10)`.

### 2.1 How to branch?

| Approach | Use when | Don't use when |
| --- | --- | --- |
| `if / else if`, guard clauses | ranges, compound conditions | comparing one variable against many constants |
| Switch expression (Java 14+) | closed value sets, want the compiler to check coverage | range conditions like `score >= 8` |
| Pattern switch (Java 21) | branching on type, with `when` | open type sets other modules extend |
| Polymorphism, `Map<Key, Handler>` | branches by "type" that keep growing | 2–3 simple, stable branches |

A switch expression over an enum without `default`: adding a constant and forgetting to handle it is a compile error right where it matters.

## 3. In Java

```java
long ttlMs = 30L * 24 * 60 * 60 * 1000;        // 2,592,000,000: L suffix on the first operand
int total = Math.addExact(a, b);                // throws ArithmeticException on overflow
int shard = Math.floorMod(key.hashCode(), 10);  // always 0..9, even for negative hashes
boolean same = Objects.equals(ownerId, userId); // Long, Integer, String: never ==

int x = 5;
x = x++;                                        // x is still 5: x++ returns 5, then it's assigned back
short s = 1;
s += 5;                                         // compiles: += casts implicitly
// s = s + 5;                                   // compile error: s + 5 is an int

String fee = switch (type) {                    // enum TxType, no default
    case TOPUP -> "0%";
    case TRANSFER -> "0.1%";
    case WITHDRAW -> "0.5%";
};
```

Switching on `long`, `double` or `boolean` still isn't in a final release; primitive patterns were still a preview feature in JDK 26 (JEP 530). Other languages: C# has `checked` blocks; Node.js uses `BigInt` beyond 2^53.

::::deep[Bitwise operators and `~5`]
For each pair of bits in the same position: `&` gives 1 when both are 1, `|` when at least one is, `^` when they differ. With `5 = 0101`, `3 = 0011`: `5 & 3 = 1`, `5 | 3 = 7`, `5 ^ 3 = 6`, `5 << 2 = 20`, `5 >> 2 = 1`.

`~5 == -6` because an `int` has 32 bits: it flips the 28 leading zeros too, giving a negative number; in general `~x == -x - 1`. You meet these in permission bitmasks, feature flags, hashing (`HashMap` uses `h ^ (h >>> 16)`) and power-of-two checks: `(n & (n - 1)) == 0`.
::::

## 4. Working with AI

**Give the AI:** boundary-value tests (`0`, `-1`, `MIN_VALUE`, `MAX_VALUE`, `127` and `128`, `NaN`, `null`), turning `if` chains into switch expressions.

**Check in AI-written code:**

- [ ] Multiplications and running sums that can exceed 2.1 billion use `long` or `Math.*Exact`.
- [ ] No `Math.abs(x) % n` used as an index.
- [ ] No `==` between `Integer`, `Long` or `String`; enable Error Prone's `BoxedPrimitiveEquality`.
- [ ] Switches over the service's own enums have no `default`.
- [ ] Floating-point range checks catch `NaN`.

## 5. Exercises

### Exercise 1: A shard picker

The AI says: "Always a non-negative index; tested with 1 million UUIDs." The system has 10 shards.

```java
static int shardFor(String key, int shards) {
    return Math.abs(key.hashCode()) % shards;
}
```

Find an input that breaks it, and fix it without moving any existing key.

::::deep[Solution to Exercise 1]
`Math.abs(Integer.MIN_VALUE)` returns `MIN_VALUE` itself. The string `"polygenelubricants"` has a `hashCode()` of exactly `Integer.MIN_VALUE`, so the function returns `-8` and `shards[-8]` throws `ArrayIndexOutOfBoundsException`. A million UUIDs almost surely never hit it (probability 1/2^32).

Don't switch wholesale to `Math.floorMod`: for negative hashes the formulas differ (`h = -13`: `abs` gives 3, `floorMod` gives 7), so every negative-hash key would move shards. Block only the value that could never be stored:

```java
int h = key.hashCode();
if (h == Integer.MIN_VALUE) return 0;   // used to throw, so no data lives here
return Math.abs(h) % shards;
```
::::

### Exercise 2: 403s after a refactor

After a deploy, 403s on `GET /orders/{id}` rise from 0.1% to 38%, matching the share of mobile requests. Logs: `ownerId=10452 currentUserId=10452 allowed=false`. The diff changed a DTO's `long ownerId` to `Long ownerId`. The check is `order.ownerId() == principal.userId()`; the web principal returns `long`, mobile returns `Long`. Diagnose, the 15-minute action, the root fix.

::::deep[Solution to Exercise 2]
- **Diagnosis**: web compares `Long` with `long`; Java unboxes and compares values, so it works. Mobile compares `Long` with `Long`: `==` compares two objects, equal only for ids in -128..127. Tests used ids 1 to 50, so they passed.
- **15 minutes**: roll back, or hotfix with `Objects.equals(...)`. This bug wrongly denies rather than wrongly allows, so no data leaked.
- **Root fix**: make `BoxedPrimitiveEquality` a build error; keep ids as `long` in the domain; authorization tests use ids above 127.
::::

## Summary

- `int` overflow wraps silently: use `long` or `Math.*Exact`.
- `%` takes the dividend's sign; for non-negative indexes use `Math.floorMod`.
- `==` on objects compares identity; compare values with `equals`.
- Every comparison with `NaN` is `false`.
- Closed sets: a switch expression without `default`; ever-growing "types": polymorphism.

Read more: [Loops and methods](/en/posts/java-co-ban-phan-2).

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
