---
title: "Java basics: operators, branching and why the machine doesn't compute like paper"
description: "Building a remember-me box for 30 days and tripping several times in a row: the expiry is negative, a remainder is negative too, and == says two equal ids differ. Each stumble is one operator, and then it is time to choose between if and switch."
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
Java calculates with numbers of a fixed size, so multiplying too far gives a negative number and dividing two whole numbers drops the fraction. Compare two objects with `equals`, because `==` only asks whether they are in the same place. Write `if` for conditions and ranges. For a fixed list of choices, the arrow form of `switch` lets Java remind you when you leave one out.
:::

::::sheet
### Integer division and the % remainder
Dividing two integers drops the fraction. The remainder from `%` takes the dividend's sign, so it can be negative.

```java
17 / 5;                 // 3
-17 / 5;                // -3, truncated toward zero
-17 % 5;                // -2, sign of the dividend
Math.floorMod(-17, 5);  // 3, non-negative remainder
```

### Comparing with == and equals, short-circuiting
On objects, `==` compares addresses and `equals` content. `&&` and `||` **short-circuit**, so the right side runs only when needed.

- `Integer` 127 `==` 127 is `true` thanks to the cache
- `Integer` 128 `==` 128 is `false`
- Compare wrappers and `String` with `equals`
- `user != null && user.isActive()` is null-safe

### The ++ operator and int overflow
`a++` returns the old value, `++a` the new one. An `int` is 32 bits in **two's complement**, and overflow wraps around silently.

| Expression | Result |
| --- | --- |
| `x = x++` | `x` unchanged |
| `Integer.MAX_VALUE + 1` | `MIN_VALUE` |
| `~5` | `-6`, since `~x == -x - 1` |

### Choosing between if and a switch expression
`if` handles any condition, including ranges. A **switch expression** (since Java 14) chooses by concrete value, and the compiler reports missing cases.

```mermaid
flowchart TD
  A{"Branch on what?"} -->|"Range, condition"| B["if / else if"]
  A -->|"Concrete value"| C["switch expression"]
  A -->|"Type, Java 21"| D["pattern switch"]
  A -->|"Kind, keeps growing"| E["Polymorphism"]
```

### Arrow switch and pattern matching
The arrow form needs no `break`. Since Java 21, a switch can also match types.

```java
String name = switch (day) {
  case 1 -> "Sunday";
  case 2, 3, 4, 5, 6, 7 -> "Day " + day;
  default -> throw new IllegalArgumentException();
};
```

### Remember
- Use `Math.floorMod` for a non-negative remainder.
- With `short s`, `s += 1` compiles but `s = s + 1` doesn't.
- `long`, `double`, `boolean` can't be used in a classic switch.
- When branches on an object's kind keep growing, use polymorphism.
### Interview points
- `Integer a = 128, b = 128; a == b`? → `false`, because the cache only covers -128 to 127.
- Is `count++` thread-safe? → No, use `AtomicInteger`.
- Why a switch expression over a classic switch? → The compiler reports missing cases.
### Common mistakes
- Forgetting `break` in a classic switch, so the next case runs too.
- Writing `flag ? 1 : nullableInteger`, which throws `NullPointerException` on `null`.
- Checking a score with `score < 0 || score > 10`, which misses `NaN`.
::::

The login page has a box that says "remember me for 30 days". A customer ticks it, logs in, clicks through to another page and is asked to log in again. It happens to everyone. The expiry is calculated in milliseconds, thousandths of a second:

```java
long ttl = 30 * 24 * 60 * 60 * 1000;    // -1702967296
```

When it was written, someone tried it with 1 day and got 86,400,000, which is right. With 30 days the result is negative, so the login had expired before it began. The `*` is an operator, a symbol that tells the machine to do a calculation. Java's operators follow a few rules that differ from arithmetic on paper.

## An int multiplication overflows even when assigned to a long

`ttl` is a `long`, which can hold very large numbers, so the line looks harmless. But Java works out the right-hand side first. All five numbers there are `int`, a whole-number type that only reaches about 2.1 billion, so the multiplication is done at `int` size as well. The result should be 2.592 billion. It doesn't fit, so it wraps around to a negative number, and the result is already wrong before it is assigned to `ttl`.

Make the first number a `long` and the whole multiplication is done at `long` size: `30L * 24 * 60 * 60 * 1000` gives `2592000000`. In real code I write `Duration.ofDays(30).toMillis()` and skip the arithmetic. Why the number wraps around is covered in [part 3](https://steelreed.com/en/posts/bien-va-kieu-du-lieu-java/).

Division follows the types on both sides too. `7 / 2` is 3, with the fraction dropped. To get 3.5, one side must have a fraction, as in `7 / 2.0`.

## The % operator returns a negative when the dividend is negative

More and more people are logged in, so the team splits the login data across 10 drawers (shards), numbered 0 to 9, so that each one holds less. To find a customer's drawer, take a number that belongs to the customer, divide it by 10 and keep the remainder, using the `%` operator. `57 % 10` is 7, so that one goes in drawer 7.

The number comes from the username through `hashCode()`, a method that turns text into a whole number. It can be negative:

```java
-7 % 10;                // -7
Math.floorMod(-7, 10);  // 3
```

In Java the remainder takes the sign of the number being divided. There is no drawer -7, so the program stops with `Index -7 out of bounds for length 10`. Python would give 3. When you need a remainder that is never negative, use `Math.floorMod`.

## The == operator gives wrong answers for Long values above 127

A customer opens the list of devices they are logged in on. The code has to check that the person looking is the owner:

```java
Long ownerId = 128L, userId = 128L;
ownerId == userId;                  // false
Objects.equals(ownerId, userId);    // true
```

Lowercase `long` holds the number itself, so `==` compares two numbers. Capital `Long` is an object. The variable only holds the object's address, and `==` compares two addresses. Here there are two objects in two places, both containing 128.

This bug is hard to spot because with 127, `==` gives `true`. Java keeps ready-made objects for the numbers -128 to 127 and shares them, so testing with ids 5 and 12 works, and it goes wrong at id 128. For objects, `String` included, I always use `equals`, or `Objects.equals` when one of them may be `null`, meaning it doesn't point anywhere yet.

To combine comparisons, use `&&` (and) and `||` (or). Java reads from left to right and stops as soon as the answer is certain, which is called short-circuiting. That makes `user != null && user.isActive()` safe: if `user` is `null`, the second half never runs.

## A switch expression must cover every enum value

The requirement changes: remember for 30 days on the web, 90 on a phone, and only one day on a shared machine at the counter. For a choice from a fixed list like this, I write a `switch`:

```java
enum Device { WEB, PHONE, SHARED }      // enum: a type with exactly these values

int days = switch (device) {
    case WEB -> 30;
    case PHONE -> 90;
    case SHARED -> 1;
};
```

A few months later someone adds `TV` to `Device` and forgets this piece of code. Java refuses to compile it and says `the switch expression does not cover all possible input values`. You get that reminder because there is no `default` branch, the branch for everything else. With `default -> 30`, the TV would quietly get 30 days.

Older code often has `case WEB:` with a colon. That form needs a `break` at the end of every branch, and without it the program runs on into the next one.

`if` suits ranges and combined conditions, such as `if (days > 30 && !trusted)`. When you find yourself copying the same set of branches into several places, or each branch grows to a dozen lines, it is time to give each kind its own class; see [polymorphism](https://steelreed.com/en/posts/ke-thua-dong-goi-va-da-hinh/).

## Exercises

### Exercise 1: Fix a shard method built on Math.abs and hashCode

An AI writes the method that picks a drawer and says "always non-negative, tested with 1 million random strings". `Math.abs` gives the absolute value. The system has 10 drawers and has been running for months.

```java
static int shardFor(String key, int shards) {
    return Math.abs(key.hashCode()) % shards;
}
```

There is still one value that breaks it. Find it, then fix it without moving any existing customer to another drawer.

::::deep[Solution to Exercise 1]
An `int` goes down to -2,147,483,648 but only up to 2,147,483,647, so the smallest number has no positive partner. `Math.abs(Integer.MIN_VALUE)` returns the same number, still negative. The string `"polygenelubricants"` has exactly that `hashCode()`, and the method returns `-8`. A million random strings will almost certainly miss it, because the chance is 1 in 2^32 each time.

Switching the whole method to `Math.floorMod` removes the error but moves people around: for a hash of -13, the old way gives 3 and `floorMod` gives 7. Every customer with a negative hash would be looked up in the wrong place. Block only the value that breaks:

```java
int h = key.hashCode();
if (h == Integer.MIN_VALUE) return 0;   // this always failed before, so no data lives here
return Math.abs(h) % shards;
```

In a brand new system, use `floorMod` from the start.
::::

### Exercise 2: 403 errors after changing long to Long

After an update, the share of order requests answered with 403 (not allowed) goes from 0.1% to 38%, exactly the share of customers on phones. The log says `ownerId=10452 currentUserId=10452 allowed=false`. The only change is `long ownerId` becoming `Long ownerId`. The check is `order.ownerId() == principal.userId()`, where `userId()` returns `long` on the web and `Long` on phones. Why is the web fine, and how do you fix it?

::::deep[Solution to Exercise 2]
On the web, one side is a `Long` and the other a `long`. Java takes the number out of the `Long` and compares two numbers, which works. On phones both sides are `Long`, so `==` compares two addresses and is only right for ids up to 127. The tests used ids from 1 to 50, so they still passed.

For now, go back to the previous version or patch it with `Objects.equals(...)`. The bug turns away people who do have access; it doesn't show anyone else's orders.

To keep it from coming back: keep ids as `long` in your own code, test with ids above 127, and turn on the `BoxedPrimitiveEquality` rule in Error Prone (a tool that looks for mistakes during compilation) so that `==` between two `Long`s breaks the build.
::::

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
