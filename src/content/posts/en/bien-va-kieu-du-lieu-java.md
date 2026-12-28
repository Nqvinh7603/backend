---
title: "Java basics: variables, data types and casting"
description: "A view counter works for two years, then one morning it shows a negative number. From that number: what a variable is, why it needs a type, and which type to use for ids, money, quantities and phone numbers."
date: 2026-11-17
area: java-core
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [primitive-types, type-casting, wrapper-classes, autoboxing, integer-overflow]
---

> **Java basics** series: [1. JVM and JDK](/en/posts/java-co-ban) · [2. Hello World and the three kinds of errors](/en/posts/hello-world-va-ba-loai-loi-java) · **3. Variables and types** · [4. Operators and branching](/en/posts/toan-tu-va-re-nhanh-java) · [5. Loops and methods](/en/posts/java-co-ban-phan-2) · [6. Arrays and strings](/en/posts/mang-va-chuoi-java)

:::summary
Every number type in Java has a fixed size, and a value that doesn't fit turns into a different number, usually without an error. Use `long` for ids, counters and running totals. Use `BigDecimal` for money, or `long` counted in the smallest unit. Phone numbers and codes that start with 0 belong in a `String`.
:::

::::sheet
### The eight primitive types in Java
A variable is a named piece of memory, and its type decides what it holds and how big it is. Java has 8 **primitive types**, while `String` is a class.

| Type | Size | To remember |
| --- | --- | --- |
| `int` | 32 bits | about ±2.1 billion |
| `long` | 64 bits | about ±9.2 × 10¹⁸, suffix `L` |
| `double` | 64 bits | 15–16 significant digits |
| `char` | 16 bits | one UTF-16 code unit |

### Primitive and reference variables
A local primitive variable holds the value itself on the stack. A **reference** variable holds only the address of an object on the heap.

```mermaid
flowchart LR
  subgraph Stack
    a["int age = 30"]
    s["String name = ref"]
  end
  subgraph Heap
    o["String object 'Vinh'"]
  end
  s --> o
```

### Wrapper classes and autoboxing
Each primitive has a wrapper class, such as `Integer` for `int`, for use in collections and to represent `null`. The compiler converts automatically, which is called **autoboxing**.

```java
Integer boxed = 42;   // Integer.valueOf(42)
int unboxed = boxed;  // boxed.intValue()
Map<String, Integer> stock = new HashMap<>();
int q = stock.get("x");          // NPE
int ok = stock.getOrDefault("x", 0);
```

### Widening and narrowing casts
Java converts a smaller type to a larger one (widening) by itself. Larger to smaller (**narrowing**) needs `(type)` and can lose data without warning.

| Expression | Result |
| --- | --- |
| `(int) 3.99` | 3, fraction cut off |
| `(byte) 200` | -56, wraps around |
| `float f = 123_456_789_123L` | only approximate |
| `Math.toIntExact(5_000_000_000L)` | throws `ArithmeticException` |

### char is a 16-bit integer
A `char` is an unsigned 16-bit integer, so you can do arithmetic on it. The first 128 codes match ASCII.

- `'7' - '0'` is 7; `'a' - 'A'` is 32
- `'A' + 'B'` prints 131, not `AB`
- `c += 1` compiles; `c = c + 1` doesn't
- `010` is 8 because a leading zero means octal

### Remember
- Local variables have no default value; fields and arrays do.
- Java doesn't define how much memory a `boolean` takes.
- A `var` variable still has a fixed type, inferred at compile time.
- Keep money in `BigDecimal`, or in a `long` in the smallest unit.
### Interview points
- Why is `0.1 + 0.2 != 0.3`? → `double` is binary and can't store 0.1 exactly.
- Does integer overflow throw? → No, it wraps around; use `Math.addExact` to get an error.
- Why is there no `List<int>`? → Generics are erased to `Object`, so you need `Integer`, at 4–5 times the memory.
### Common mistakes
- Unboxing a `null` wrapper, as in `int q = map.get("x")`, throws a `NullPointerException`.
- Casting `long` to `int` with `(int)` loses data without an error.
- Storing postal codes or branch codes as numbers drops the leading zeros.
::::

A blog counts views in a variable, `int views`. Nothing happens for two years, then one morning its most popular post has `-2147483648` views. Nobody changed the code, and the log has no errors.

A variable is a named place in memory, here named `views`. The `int` in front of it is the type, which tells Java what kind of data goes there and how much room it gets. The counter broke because the views went past the largest number an `int` can hold.

## int has 32 bits, so it overflows past its limit

A bit is a cell that can only hold 0 or 1. An `int` has 32 of them, enough to count from about minus 2.1 billion to plus 2.1 billion. Add 1 to the largest number and Java goes back to the smallest one, like a car's odometer rolling from 999999 to 000000. This is called overflow.

```java
int views = Integer.MAX_VALUE;         // 2147483647
views++;                               // add 1: becomes -2147483648
Math.addExact(Integer.MAX_VALUE, 1);   // ArithmeticException: integer overflow
```

A `long` has 64 bits and reaches about 9.2 billion billion. For ids, views and totals that grow for years I use `long` from the start; it only costs 4 more bytes per number. Keep `int` for things that are certain to stay small, like the number of items in one order. Where an overflow would mean lost money or wrong stock, add with `Math.addExact`, and the program stops and tells you right away.

## Casting long to int loses data

After switching to `long`, the result can still be wrong if the variable that receives it is an `int`. Write `int id = 5_000_000_123L;` and Java refuses to compile it. (The underscores are only there for reading, and the `L` at the end marks a `long`.)

```text
error: incompatible types: possible lossy conversion from long to int
```

It says that going from `long` to `int` may lose data. Many people add `(int)` to make the red line go away, and that is when the data is really lost:

```java
long id = 5_000_000_123L;
int wrong = (int) id;            // 705032827, someone else's id
int safe = Math.toIntExact(id);  // ArithmeticException: integer overflow
```

`(int)` is called a cast. Writing it means you accept losing data, so Java cuts off what doesn't fit and gives you a completely different number. Usually the right fix is to make the receiving variable a `long`. Casting a fraction to a whole number loses something too: `(int) 3.99` is 3.

## double has rounding errors, so use BigDecimal or long for money

Numbers with a fraction go in a `double`. Add 0.1 ten times and you expect 1:

```java
double sum = 0;
for (int i = 0; i < 10; i++) sum += 0.1;   // 0.9999999999999999

BigDecimal a = new BigDecimal("0.1");
BigDecimal b = new BigDecimal("0.2");
a.add(b);                                  // 0.3
```

A `double` is made of zeros and ones too. Written that way, 0.1 never ends, just as 1/3 becomes 0.333…, so the machine has to cut it off. The difference is tiny, and for temperatures or average scores it doesn't matter. Money has to match to the last cent, so don't keep money in a `double`.

If you have one currency and mostly add and subtract, a `long` counted in the smallest unit is the simplest choice. With tax, interest or exchange rates, use `BigDecimal`, Java's exact decimal type, and create it from a number in quotes as above. The [post about BigDecimal](https://steelreed.com/en/posts/wrapper-bigdecimal-va-string/) goes further.

## Use String for phone numbers and codes with leading zeros

Phone numbers, postal codes and branch codes look like numbers, but nobody adds them together. Store them in a number type and the leading 0 is gone. Use `String`, the type for text. In Java source code, a leading 0 also changes the value: `int code = 010;` gives 8, because Java reads it as a number in base 8.

## Primitive types, reference types and null when unboxing

`int`, `long`, `double`, `boolean` (true or false), `char` (one character) and the less common `byte`, `short` and `float` are called primitive types. The variable holds the value itself. `String` starts with a capital letter and belongs to another family. Its variables hold an address that leads to the data, called a reference, and that address may not lead anywhere yet. In that case it is `null`.

`int` has a capitalised version, `Integer`, for when you need to put a number in a list or a lookup table. Java converts between the two by itself (going from `Integer` back to `int` is called unboxing), and it fails when the `Integer` is `null`:

```java
Map<String, Integer> stock = new HashMap<>();   // lookup table: product name, quantity
int a = stock.get("pen");                       // NullPointerException
int b = stock.getOrDefault("pen", 0);           // 0
```

There is no "pen" in the table, so `get` returns `null`. Java can't turn `null` into an `int`, so it throws a `NullPointerException` and the program stops. Before you write `getOrDefault`, decide whether a missing product means a quantity of 0 or an unknown quantity.

When I read code again, including code an AI wrote, I look for three things first: `double` next to money, the text `(int)`, and the result of `get` assigned straight to an `int`.

## Exercises

### Exercise 1: Compare money totals with BigDecimal

This method takes a list of prices and the amount the customer paid, and says whether it is enough. An AI wrote it with the note "switched to BigDecimal, so money is exact". With prices `[0.1, 0.2]` and a payment of `0.30` it says no. There are two bugs to find.

```java
static boolean isPaidInFull(double[] prices, BigDecimal paid) {
    BigDecimal total = BigDecimal.ZERO;
    for (double p : prices) total = total.add(new BigDecimal(p));
    return total.equals(paid);
}
```

::::deep[Solution to Exercise 1]
The first bug: the prices come in as `double`, so they are already slightly off, and `new BigDecimal(p)` copies that difference faithfully. `new BigDecimal(0.1)` is `0.1000000000000000055511151231257827021181583404541015625`. Prices should be `BigDecimal`s created from text from the very beginning. If you have to accept a `double`, use `BigDecimal.valueOf(p)`.

The second bug: `equals` on `BigDecimal` also compares the number of digits after the decimal point, so `0.3` differs from `0.30`. Compare amounts with `compareTo`, which returns 0 when they are equal.

```java
static boolean isPaidInFull(List<BigDecimal> prices, BigDecimal paid) {
    BigDecimal total = BigDecimal.ZERO;
    for (BigDecimal p : prices) total = total.add(p);
    return total.compareTo(paid) == 0;
}
```
::::

### Exercise 2: Fix a view counter that overflows

At 09:12, the views of a hot post jump from `2147483100` to `-2147483196`. The database column is a `BIGINT`, a 64-bit type. Where is the bug, what do you do in the first 15 minutes, and what is the real fix?

::::deep[Solution to Exercise 2]
The number went past the largest `int` and wrapped around. The column has 64 bits, so it isn't the database. Somewhere in the Java code there is an `int views`, or the addition is done in `int`.

First 15 minutes: stop writing negative values to the database so it doesn't get worse, and hide negative numbers on the screen.

The real fix: change every place that holds the views to `long`. Better still, let the database do the adding with `UPDATE post SET views = views + 1 WHERE id = ?`, so you don't read, add and write back. Add a test that starts at `Integer.MAX_VALUE - 1` and adds 2.
::::

## Useful phrases for interviews

- "I **never use `double` for money**; I use `BigDecimal` with an explicit rounding mode, or store minor units as a `long`."
- "Narrowing casts can **silently lose data**, so where it matters I use `Math.toIntExact` and let it fail fast."
- "**Overflow wraps around silently** in Java, so for anything that can grow, such as counters or totals, I pick `long` or the `*Exact` methods."
- "**Unboxing a null** `Integer` throws a `NullPointerException`, so I use `getOrDefault` on maps of counters."
- "Collections only hold objects, so every `int` gets **boxed** into an `Integer`, which costs memory and **cache locality**."
- "`var` is still **statically typed**; it just lets the compiler **infer** the type from the initializer."
- "A local variable has **no default value**; the compiler rejects reading it before it's assigned."
- "For large numeric data I'd use a **primitive array** rather than a list of wrappers."
- "A Java `char` is a **UTF-16 code unit**, so it only matches ASCII for the first 128 characters."
- "I always pass the **character encoding** explicitly, usually UTF-8, instead of relying on the platform default."
- "A `float` keeps about seven **significant digits**, not seven decimal places."
