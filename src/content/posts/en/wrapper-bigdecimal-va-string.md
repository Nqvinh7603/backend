---
title: "Object-oriented programming: wrapper classes, BigInteger/BigDecimal and String"
description: "For the same invoice, the cart says VAT is 99,999 VND and accounting says 100,000. From that one missing dong: how to round, three easy mistakes with BigDecimal, and what happens when you compare Integer, Long and String with ==."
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
Keep money in a `BigDecimal`, or in a `long` counted in the smallest unit, never in a `double`. Round in one place that accounting has agreed to, and when you split an amount, someone has to receive the remainder. Compare two `BigDecimal`s with `compareTo`, and `Integer`, `Long` and `String` with `equals`.
:::

::::sheet
### Wrapper classes and autoboxing in Java
Primitives aren't objects, so each type has a **wrapper** class that works in generics and accepts `null`. **Autoboxing** means the compiler converts between `int` and `Integer` for you.

| Primitive | Wrapper |
| --- | --- |
| `int` | `Integer` |
| `long` | `Long` |
| `double` | `Double` |
| `char`, `boolean` | `Character`, `Boolean` |

### Comparing Integer with == and unboxing null
`Integer.valueOf` reuses objects for -128 to 127, so `==` only happens to work in that range. Unboxing `null` throws a `NullPointerException`.

```java
Integer x = 127, y = 127;  x == y;  // true
Integer a = 128, b = 128;  a == b;  // false
a.equals(b);                        // true
Integer count = map.get("x");
int c = count;          // NPE if the key is missing
list.remove(1);         // removes index 1, not value 1
```

### Calculating money with BigDecimal
`double` can't hold 0.1 exactly. `BigDecimal` keeps a whole number plus a **scale**, the number of decimal digits.

- Create it from a `String` or `valueOf`, never a `double`
- Always divide with a scale and a `RoundingMode`
- Compare values with `compareTo`, because `equals` also compares scale
- Use a `NUMERIC(19, 4)` database column, never `FLOAT`

### BigInteger: mod and remainder differ on negatives
`BigInteger` holds whole numbers of any size. `remainder` keeps the dividend's sign, while `mod` is always in `[0, m)`.

| Operation | Result |
| --- | --- |
| `-7 remainder 5` | `-2` |
| `-7 mod 5` | `3` |
| `mod` with a negative modulus | `ArithmeticException` |

### Joining strings with String and StringBuilder
A `String` is **immutable**, so threads can share it safely. Joining with `+` in a loop creates a new string each pass and costs O(n²).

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
- `Double.MIN_VALUE` is the smallest positive value, still above 0.
- Use `mod` for a shard index when the number may be negative.
### Interview points
- With `Integer a = 1000, b = 1000`, what is `a == b`? → `false`, because 1000 is outside the cache.
- Why not use `double` for money? → It can't represent 0.1 exactly.
- Is `BigDecimal` a safe `HashMap` key? → Be careful, `2.0` and `2.00` are different keys.
### Common mistakes
- Writing `new BigDecimal(0.1)` and getting `0.1000000000000000055...`.
- Dividing 1 by 3 with `divide` and no scale, which throws `ArithmeticException`.
- Adding to a `Long` in a big loop, which creates millions of objects.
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

An invoice has three lines of 333,333 VND each, with 10% VAT. The cart screen says the tax is 99,999. The accounting report says 100,000. Both sides use `BigDecimal`, Java's exact decimal type, and if you go through the calculations one by one, neither of them is wrong.

## Rounding VAT per line or per invoice

10% of 333,333 is 33,333.3. The cart rounds each line to 33,333 and adds the three together. Accounting adds up the whole invoice first, 999,999, takes 10% to get 99,999.9 and only then rounds, to 100,000. Either way is fine. A system that does both will disagree with itself at every reconciliation.

This is a question for accounting to answer, so ask them first. Once you have the answer, put it in exactly one method, and have everything that needs VAT call it:

```java
static BigDecimal vat(BigDecimal amount) {
    return amount.multiply(new BigDecimal("0.10"))
                 .setScale(0, RoundingMode.HALF_UP);   // 99999.90 becomes 100000
}
```

`setScale(0, …)` means keep 0 digits after the decimal point. `HALF_UP` rounds the way you learned at school, with a half going up. Reports that add up a great many numbers sometimes use `HALF_EVEN`, where an exact half goes to the even number, so that the differences don't all pile up on one side.

Splitting an amount loses money in a similar way. Divide 100,000 among three people and each gets 33,333, which adds up to 99,999. Changing the rounding mode doesn't fix this, because the division has a remainder. Somebody has to pay the remainder, and the parts must add up to the amount you started with. Exercise 1 practises exactly this.

## Three BigDecimal mistakes: creating, dividing, comparing

Money doesn't go in a `double` because that type stores numbers as zeros and ones, and 0.1 in binary goes on forever, so it has to be cut off. `0.1 + 0.2` gives `0.30000000000000004`. `BigDecimal` avoids this by keeping a whole number plus a note of how many digits come after the decimal point, called the scale. `19.99` is kept as 1999 with a scale of 2.

When you use `BigDecimal`, watch three places:

```java
new BigDecimal(0.1);      // 0.1000000000000000055511151231257827021181583404541015625
new BigDecimal("0.1");    // 0.1

BigDecimal three = new BigDecimal("3");
BigDecimal.ONE.divide(three);
// ArithmeticException: Non-terminating decimal expansion; no exact representable decimal result.
BigDecimal.ONE.divide(three, 4, RoundingMode.HALF_UP);     // 0.3333

new BigDecimal("2.0").equals(new BigDecimal("2.00"));      // false
new BigDecimal("2.0").compareTo(new BigDecimal("2.00"));   // 0, meaning equal
```

The first line is given a `double`, so it copies the error along with it. Create it from a number in quotes.

`divide` without a number of digits throws an exception when the division doesn't come out even. A test with 100 divided by 4 stays green, and it breaks on the first invoice split three ways, so always state the digits and the rounding mode.

`equals` compares the scale too, so it treats `2.0` and `2.00` as different. As keys in a `HashMap` they become two keys. Compare money with `compareTo(...) == 0`.

If there is one currency and mostly adding and subtracting, I choose a `long` counted in the smallest unit, such as the dong or the cent. It is fast and avoids all three problems. With tax, interest or exchange rates, use `BigDecimal`. The database column follows the Java type: `BIGINT` for `long`, `NUMERIC(19, 4)` for `BigDecimal`. For whole numbers beyond `long` there is `BigInteger`, which business code rarely needs.

## Comparing Long with == breaks from 128 on

Java's lists and `Map`s can only hold objects, and `int` and `long` aren't objects. So each number type has a class that wraps it, called a wrapper: `Integer` for `int`, `Long` for `long`. Java wraps (boxing) and unwraps (unboxing) by itself when needed, and you rarely notice until you run into these two:

```java
Long a = 127L, b = 127L;    // a == b is true
Long c = 128L, d = 128L;    // c == d is false
Objects.equals(c, d);       // true

Map<String, Integer> stock = new HashMap<>();
int q = stock.get("x");     // NullPointerException
```

`==` between two objects checks whether they are the same object in memory. Java keeps ready-made objects for the numbers -128 to 127 and shares them, so small numbers happen to work. Tests tend to use ids 1, 2 and 3, while a real customer has id 10452. Use `Objects.equals`, or keep ids as `long` in your own code.

The last line fails during unboxing: there is no key `x`, so `get` returns `null`, and Java can't get an `int` out of `null`.

## Compare Strings with equals, join them with StringBuilder

A `String` is an object too. Two strings with the same letters aren't necessarily the same object, so compare them with `equals`. A string also can't be changed once it exists (it is immutable). That is why many places can hold the same one without worrying that somebody will alter it.

The price is that every join creates a new string. For a few pieces on one line, use `+`. If you already have a list, use `String.join(",", ids)`. In a loop, use a `StringBuilder`; the post about [arrays and strings](https://steelreed.com/en/posts/mang-va-chuoi-java/) measures how far apart the two are.

## Exercises

### Exercise 1: Splitting a bill evenly with BigDecimal

An AI writes a method that splits a bill evenly, with the note "accurate to the last dong because it uses `BigDecimal` and `HALF_UP`":

```java
BigDecimal[] split(BigDecimal total, int n) {
    BigDecimal share = total.divide(BigDecimal.valueOf(n), 0, RoundingMode.HALF_UP);
    BigDecimal[] parts = new BigDecimal[n];
    Arrays.fill(parts, share);
    return parts;
}
```

Find the bug, think of a test that turns it red, then fix it.

::::deep[Solution to Exercise 1]
The parts don't add up to the total. 100,000 split three ways becomes three parts of 33,333, 1 dong short. 200,000 becomes three parts of 66,667, which is 200,001, so the customers pay 1 dong too much.

Test: let `total` run from 1 to 1,000,000 and `n` from 1 to 10; every time, the parts must add up to `total`.

Fix: round down (`RoundingMode.DOWN`), work out what is missing as `total - share × n`, and add 1 dong each for that many people at the front. Who pays the odd dong is a business decision. Ask, and don't let the AI choose.
::::

### Exercise 2: 403 errors for users with id 128 and above

Some customers open their own order and get a 403 (not allowed). The log has `userId=128 owner=128 allowed=false` and `userId=97 owner=97 allowed=true`. The check is `if (order.getUserId() == currentUser.getId())`, and both methods return `Long`. Why does it happen, what do you do in the first 15 minutes, and how do you make sure it doesn't come back?

::::deep[Solution to Exercise 2]
`==` checks whether both sides are the same object. Ids up to 127 come from the shared cache, so they are the same object. From 128 on they are two separate objects.

First 15 minutes: change it to `Objects.equals(a, b)`, ship it, and watch whether the `allowed=false` lines go down.

So it doesn't come back: use ids above 127 in the test data, and turn on the `RC_REF_COMPARISON` rule in SpotBugs, a tool that looks for mistakes during the build.
::::

## Useful phrases for interviews

- "For money, I use `BigDecimal` **built from strings**, with an **explicit rounding mode**, and I compare with `compareTo`."
- "Comparing `Integer`s with `==` only works **by accident** inside the cache range, so I always use `equals`."
- "Strings are **immutable**, so concatenating in a loop is quadratic; I'd use a `StringBuilder` or `String.join`."
- "The wrapper constructors are **deprecated for removal**, so I use `valueOf` or plain autoboxing."
- "A narrowing conversion like `byteValue()` **silently truncates**, so I validate the range first."
- "`Double.MIN_VALUE` is the **smallest positive** double, not the most negative one."
- "`BigInteger.mod` is **never negative**, so I use it for shard or ring indexes."
- "For an export of millions of rows, I'd **stream line by line** instead of building one giant string."
