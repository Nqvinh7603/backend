---
title: "Java basics: variables, data types and casting"
description: "Why numbers go wrong without any error: overflow, rounding, lossy casts and null on unboxing; how to pick a type for money, ids, counters and codes; the 8 primitive types, primitives vs references, wrappers; how to review AI-written code that touches numbers."
date: 2026-11-17
area: java-core
level: junior
kind: concept
series: backend-fundamentals
tags: [primitive-types, type-casting, wrapper-classes, autoboxing, integer-overflow]
---

> **Java basics** series: [1. JVM and JDK](/en/posts/java-co-ban) · [2. Hello World and the three kinds of errors](/en/posts/hello-world-va-ba-loai-loi-java) · **3. Variables and types** · [4. Operators and branching](/en/posts/toan-tu-va-re-nhanh-java) · [5. Loops and methods](/en/posts/java-co-ban-phan-2) · [6. Arrays and strings](/en/posts/mang-va-chuoi-java)

:::summary
```mermaid
flowchart LR
  V["Value"] --> B{"Fits the box?"}
  B -->|"fits"| OK["Correct"]
  B -->|"integer too big"| W["Wraps to negative"]
  B -->|"fraction"| R["Rounded"]
  B -->|"cast to smaller box"| T["Truncated"]
```

- Each numeric type is a fixed-size box of bits; a value that doesn't fit wraps, rounds or gets cut, silently.
- `int` stops at ±2.1 billion: counters, totals and large ids use `long`; to fail on overflow, use `Math.addExact`.
- `double` is approximate binary: `0.1 + 0.2` is `0.30000000000000004`; money uses `BigDecimal` or a `long` in the smallest unit.
- A primitive variable holds the value; a reference variable holds an object's address, and can be `null`.
- Unboxing a `null` `Integer` throws `NullPointerException`; codes with a leading zero (postal codes, month `08`) belong in a `String`.

**Read on if:** you're about to store money, ids or counters, or review AI-written code with `double`, `(int)` or `Integer`.
:::

::::sheet
### The eight primitive types
A **variable** is a name bound to a piece of memory; its **type** decides how big that memory is. Java has 8 primitives; `String` is a class, not a primitive.

| Type | Size | To remember |
| --- | --- | --- |
| `int` | 32 bits | about ±2.1 billion |
| `long` | 64 bits | about ±9.2 × 10¹⁸, suffix `L` |
| `double` | 64 bits | 15–16 significant digits |
| `char` | 16 bits | one UTF-16 code unit |

### Primitives and references
A local primitive variable holds **the value itself** on the stack; a reference variable holds only **the address** of an object on the heap.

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

### Wrappers and boxing
Each primitive has a **wrapper** (`int → Integer`) for use with collections and to represent `null`. The compiler converts automatically (**autoboxing**).

```java
Integer boxed = 42;   // Integer.valueOf(42)
int unboxed = boxed;  // boxed.intValue()
Map<String, Integer> stock = new HashMap<>();
int q = stock.get("x");          // NPE
int ok = stock.getOrDefault("x", 0);
```

### Casting
Narrow to wide is automatic (**widening**); wide to narrow needs `(type)` (**narrowing**) and loses data without warning.

| Expression | Result |
| --- | --- |
| `(int) 3.99` | 3, fraction cut off |
| `(byte) 200` | -56, wraps around |
| `float f = 123_456_789_123L` | value drifts |
| `Math.toIntExact(5_000_000_000L)` | throws `ArithmeticException` |

### Characters are numbers too
A `char` is an unsigned 16-bit integer, so you can do arithmetic on it. ASCII is just the first 128 codes.

- `'7' - '0'` is 7; `'a' - 'A'` is 32
- `'A' + 'B'` prints 131, not `AB`
- `c += 1` compiles; `c = c + 1` doesn't
- `010` is 8: a leading zero means octal

### Remember
- Local variables have no default value; fields and arrays do.
- `boolean` isn't 1 bit; the JVM doesn't fix its size.
- `var` is still static typing, inferred at compile time.
- Money: `BigDecimal` or a `long` in the smallest unit.
### Interview points
- Why is `0.1 + 0.2 != 0.3`? → `double` is binary; 0.1 has no exact form.
- Does integer overflow throw? → No, it wraps; use `Math.addExact`.
- Why no `List<int>`? → Erasure to `Object`; boxing costs 4–5× memory.
### Common mistakes
- Unboxing a `null` wrapper, e.g. `int q = map.get("x")`: NPE.
- Casting `long` to `int` with `(int)`, silently losing data.
- Storing postcodes or branch codes as numbers: leading zeros vanish.
::::

## 1. The real problem

A view counter typed `int` ran fine for two years, then one morning the dashboard showed `-2147483648`. The same week, a report summing ten orders of 0.1 million in `double` printed `0.9999999999999999`, and a `long` id 5,000,000,123 cast to `int` became 705,032,827, someone else's id. Not one line threw an exception.

## 2. Why numbers go wrong without an error

**Key idea:** numbers live in boxes with a fixed number of bits; a value that doesn't fit gets transformed, and most languages do that silently.

```mermaid
flowchart TD
  N["Number to store"] --> I["Integer: 32 or 64 bits"]
  N --> F["Real: binary floating point"]
  I --> O["Past max: wraps around<br/>MAX + 1 = MIN"]
  I --> C["Cast to fewer bits:<br/>keeps the low bits"]
  F --> P["0.1 has no exact form:<br/>errors accumulate"]
```

| Symptom | Java example | Also in |
| --- | --- | --- |
| **Overflow** | `Integer.MAX_VALUE + 1` is `-2147483648` | Go, C#: wrap around; PostgreSQL does the opposite and errors past `integer` |
| **Floating-point error** | `0.1 + 0.2` is `0.30000000000000004` | JavaScript, Python, PostgreSQL `real`/`double precision` columns |
| **Narrowing cast** | `(int) 5_000_000_123L` is `705032827` | Go `int32(x)`, C `(int)` |
| **Null instead of a number** | `int q = map.get("x")` throws NPE | Kotlin `!!`, nullable SQL columns |

A common backend trap: JavaScript numbers are `double`, so an id above 2⁵³ − 1 (`9007199254740991`) sent as JSON gets rounded in the frontend.

## 3. Mental model

**Key idea:** picking a type means answering four questions: how large can it get, must it be exact, can it be absent, will anyone ever do arithmetic on it.

| Type | Use when | Don't use when |
| --- | --- | --- |
| `int` | array indexes, quantity in one order, age | long-lived counters, money totals, auto-increment ids of a big table |
| `long` | ids, millisecond timestamps, counters, money in the smallest unit (dong, cents) | you need fractions of varying precision (interest, FX rates) |
| `double` | measurements, statistics, coordinates: small error is fine | money, quantities that must match exactly |
| `BigDecimal` | money with fractions, interest, multiple currencies | a hot loop of millions of operations where `long` is enough |
| `Integer`, `Long` (wrappers) | collections, generics, nullable columns | local variables, loop counters |
| `String` | codes with a leading zero: postal codes, branch codes, phone numbers | values you add, subtract or compare by size |

Values that cross a boundary (JSON, database) need their type checked at both ends: a `BIGINT` column read into an `int` field overflows on the way in.

## 4. In Java

**Key idea:** the 8 primitive types are fixed boxes; narrowing needs an explicit `(type)` and never warns, so use the `*Exact` methods where overflow is a bug.

```java
int views = Integer.MAX_VALUE;
views++;                                   // -2147483648, no exception
Math.addExact(Integer.MAX_VALUE, 1);       // throws ArithmeticException: integer overflow

long id = 5_000_000_123L;
int wrong = (int) id;                      // 705032827: keeps only the low 32 bits
int safe = Math.toIntExact(id);            // throws ArithmeticException

double sum = 0;
for (int i = 0; i < 10; i++) sum += 0.1;   // 0.9999999999999999
BigDecimal money = new BigDecimal("0.1").add(new BigDecimal("0.2")); // 0.3
long priceVnd = 199_000L * 3;              // 597000: VND in dong

Map<String, Integer> stock = new HashMap<>();
int q = stock.getOrDefault("x", 0);        // stock.get("x") would throw NPE on unboxing
int code = 010;                            // 8: a leading zero means octal
```

Other languages: Go wraps like Java and has no `addExact` (check yourself or use `math/big`); C# has `checked { }` blocks that throw `OverflowException`; Node.js has `BigInt` for large integers. The results in the block above were run on JDK 21. Binary and two's complement come in [operators and branching](/en/posts/toan-tu-va-re-nhanh-java).

::::deep[The 8 primitive types: size, range, default value]
A type decides how big a variable's memory is and which operations are allowed on it.

Knowing the range of `int` (±2.1 billion) and the precision of `float`/`double` covers most decisions.

| Type | Size | Range / precision | Default (as a field) |
| --- | --- | --- | --- |
| `byte` | 8 bits | -128 … 127 | `0` |
| `short` | 16 bits | -32,768 … 32,767 | `0` |
| `int` | 32 bits | about ±2.1 billion (-2³¹ … 2³¹-1) | `0` |
| `long` | 64 bits | about ±9.2 × 10¹⁸ | `0L` |
| `float` | 32 bits | about 6–7 significant digits | `0.0f` |
| `double` | 64 bits | about 15–16 significant digits | `0.0` |
| `char` | 16 bits | one UTF-16 code unit, `'\u0000'` to `'\uFFFF'` | `'\u0000'` |
| `boolean` | not specified | `true` / `false` | `false` |

`String` is an immutable class, not a primitive ([wrapper classes, BigDecimal and String](/en/posts/wrapper-bigdecimal-va-string)).

:::pitfall[Common misconceptions about Java primitive types]{level=junior}
- `boolean` is **not 1 bit**: HotSpot uses one byte per element of a `boolean[]` and treats a boolean on the stack as an `int`.
- **Local variables have no default**: reading one before assigning it is a compile error.
- `"😀".length() == 2`: an emoji takes two `char`s (a surrogate pair).
:::

- Six numeric types (four integer, two floating-point), plus `char` and `boolean`.
- The JVM specification leaves the size of `boolean` open.
- Defaults exist only for **fields** and array elements.
- `'\u0000'` is the NUL character, not an "empty character". Java has no `''` literal.
- `float`/`double` are precise to 6–7 / 15 **significant digits** (counted from the first non-zero digit), not "decimal places": `0.123456789f` becomes `0.12345679`, `1234.56789f` becomes `1234.5679`.
- A surrogate pair is two UTF-16 units joined together; a `char` is not always one user-visible character.
- Immutable: it can't be changed once created.
::::

::::deep[Primitives and references in memory, and why they are separate]
Read [the JVM post](/en/posts/java-co-ban) and [Hello World](/en/posts/hello-world-va-ba-loai-loi-java) first.
A local primitive holds its value on the stack; a reference only holds the *address* of an object on the heap.

The stack is per method call and cleaned up when the method returns; the heap holds objects and is cleaned up by the GC.

```mermaid
flowchart LR
  subgraph Stack["Stack (main's frame)"]
    a["int age = 30"]
    s["String name = ref"]
  end
  subgraph Heap
    o["String object 'Vinh'"]
  end
  s --> o
```

That's why passing an array to a method lets it change the array, while passing an `int` doesn't ([loops and methods](/en/posts/java-co-ban-phan-2)).

Performance: an `int` is 4 bytes right in the variable, an object needs a header, a reference and an extra memory load.

| | Primitive | Reference |
| --- | --- | --- |
| Includes | The 8 types above | `String`, `Object`, arrays (`int[]` is an object too), `List`, `Map`, `Set`, your own classes |
| Cost | No methods, no `null`, no direct use with generics | A header of roughly 12–16 bytes + a reference |

That 12–16 byte header is HotSpot's default 64-bit layout up to JDK 26. **Compact object headers** shrink it to 8 bytes: a product feature in JDK 25 (enable with `-XX:+UseCompactObjectHeaders`, [JEP 519](https://openjdk.org/jeps/519)) and the default from JDK 27 ([JEP 534](https://openjdk.org/jeps/534)). An `Integer` is still several times larger than an `int`, so a million-element `List<Integer>` still costs more than an `int[]`.
::::

::::deep[Wrapper classes, boxing, unboxing and the NPE message]
Every primitive has a "wrapper" class for places that only accept objects; the compiler converts back and forth.

You need wrappers when collections only hold objects (`List<Integer>`, there is no `List<int>`), when you need `null` (a nullable column), or for utility methods.

```java
Integer boxed = 42;                    // autoboxing: the compiler writes Integer.valueOf(42)
int unboxed = boxed;                   // unboxing: the compiler writes boxed.intValue()
int parsed = Integer.parseInt("123");  // String -> int; a malformed string throws NumberFormatException
Integer.MAX_VALUE;                     // 2147483647
Character.isDigit('7');                // true
Boolean.parseBoolean("yes");           // false: only "true" (case-insensitive) is true
```

:::pitfall[Unboxing a `null` wrapper throws `NullPointerException`]{level=junior}
`Map<String, Integer> stock = new HashMap<>(); int q = stock.get("x");` throws an NPE: `get` returns `null` and the compiler inserted `.intValue()`. Fix: `getOrDefault("x", 0)`, or keep the `Integer` and check for `null`.
:::

- The eight pairs: `byte → Byte`, `short → Short`, `int → Integer`, `long → Long`, `float → Float`, `double → Double`, `char → Character`, `boolean → Boolean`.
- The NPE message names the null expression: `Cannot invoke "java.lang.Integer.intValue()" because the return value of "java.util.Map.get(Object)" is null`. The feature arrived in Java 14 ([JEP 358](https://openjdk.org/jeps/358)) behind the flag `-XX:+ShowCodeDetailsInExceptionMessages`; it is on by default since Java 15.
- The `Integer` cache and the other wrapper traps are in [wrapper classes, BigDecimal and String](/en/posts/wrapper-bigdecimal-va-string).
- Why there is no `List<int>`: type erasure turns type parameters into `Object`; boxing costs 4–5 times the memory.
::::

::::deep[Declaration, initialization, `var`, `final`]
Declaring reserves memory, initializing puts a value in; `var` lets the compiler infer the type, `final` allows one assignment.

```java
int quantity;            // declaration: reserve memory for an int
quantity = 3;            // initialization/assignment: put a value into it
double price = 19.99;    // both at once

var total = price * quantity;   // Java 10+: the compiler infers double
final int MAX_ITEMS = 100;      // can be assigned exactly once

long population = 8_100_000_000L;  // needs the L suffix, otherwise it is an int literal and too big
float ratio = 0.75f;               // 0.75 is a double literal by default; f makes it a float
```

Assign something that doesn't fit (`"abc"` to an `int`) and the compiler stops you right away.

:::tradeoff[When to use `var`]{level=junior}
`var` is still static typing. Use it when the right-hand side makes the type obvious (`var users = new ArrayList<User>()`), avoid it when it's a method call with a hard-to-guess return type.
:::

`var` is local-variable type inference, added in Java 10 ([JEP 286](https://openjdk.org/jeps/286)); the compiler infers the type at compile time.
::::

::::deep[Naming: hard rules and conventions]
Break a rule and it won't compile; break a convention and it runs, but Checkstyle or Sonar flags it.

| Kind | Convention | Example |
| --- | --- | --- |
| Variables, methods | `camelCase` | `orderTotal`, `findById()` |
| Classes, interfaces, records, enums | `PascalCase` | `OrderService` |
| Constants (`static final`) | `UPPER_SNAKE_CASE` | `MAX_RETRY` |
| Packages | lowercase, reversed domain | `com.vinhnq.billing` |

`snake_case` is legal but **not** Java convention; it usually mirrors a database column or a JSON field.

**Hard rules:** only letters, digits, `_` and `$`; no leading digit; not a keyword (`if`, `class`, `new`, `int`...) or `true`, `false`, `null`; case-sensitive (`total` differs from `Total`).

- Guess first: `abc`, `1abc`, `ab_c`, `_abc`, `$abc`, `ab-c`, `_123`, `$123`, `if`, `$if`. Only `1abc` (starts with a digit), `ab-c` (`-` is the minus operator) and `if` (a keyword) are invalid.
- `điểm` is legal too (Unicode letters), but don't use it.
- Since Java 9, `_` on its own is a keyword, so it can't be a variable name. Since Java 22, `_` has its own meaning: an **unnamed variable**, for a variable you must declare but never read, such as `catch (NumberFormatException _)` ([JEP 456](https://openjdk.org/jeps/456)).
- `$if` is fine because it's no longer a keyword. Legal doesn't mean advisable: `$` is meant for generated code, and `_123` tells the reader nothing.
::::

::::deep[Casting: widening, narrowing and results worth remembering]
Narrow to wide is automatic (widening); wide to narrow needs `(type)` (narrowing) and loses data without warning.

```mermaid
flowchart LR
  byte --> short --> int --> long --> float --> double
  char --> int
```

`int → float` and `long → float` are automatic but **can lose precision**: a `float` only has about 24 bits of mantissa.

```java
long big = 123_456_789_123L;
float f = big;                 // automatic, but now 1.23456790528E11 (already off)

double d = 3.99;
int truncated = (int) d;       // 3: the fraction is cut off, not rounded
int negative = (int) -3.99;    // -3: truncation goes toward zero
long rounded = Math.round(d);  // 4

int tooBig = 200;
byte b = (byte) tooBig;        // -56: only the low 8 bits survive, so the value wraps around

char letter = 'A';
int code = letter;             // 65: char widens to int automatically
char next = (char) (code + 1); // 'B'

int safe = Math.toIntExact(5_000_000_000L); // throws ArithmeticException instead of silently truncating
```

:::pitfall[Narrowing casts and `double` money lose data silently]{level=junior}
Narrowing a `long` to an `int` (ids, sizes, time units)? Use `Math.toIntExact`. For money, **don't use `double`** (`0.1 + 0.2` is `0.30000000000000004`); use `BigDecimal` or integers in the smallest currency unit (cents, đồng).
:::

- Why `0.1 + 0.2 != 0.3`: `double` is binary, and 0.1 has no exact binary form.
- Overflow doesn't throw, it wraps; for an exception use `Math.addExact`, `Math.multiplyExact`.
- Storing postal codes or branch codes as numbers drops the leading zero.
::::

::::deep[Characters are numbers: ASCII, Unicode and number bases]
A `char` is an unsigned 16-bit integer, so you can do arithmetic with it.

**ASCII** is a 7-bit code (values 0–127) from the 1960s:

| Character | Decimal | Hex | Note |
| --- | --- | --- | --- |
| `'\n'` | 10 | `0x0A` | line feed (LF) |
| `' '` | 32 | `0x20` | space |
| `'0'` … `'9'` | 48 … 57 | `0x30` … `0x39` | the character `'0'` is not the number 0 |
| `'A'` … `'Z'` | 65 … 90 | `0x41` … `0x5A` | |
| `'a'` … `'z'` | 97 … 122 | `0x61` … `0x7A` | lowercase = uppercase + 32 |

```java
int code = 'e';                    // 101
char letter = (char) 65;           // 'A'
int digit = '7' - '0';             // 7: turns a digit character into its value
int gap = 'a' - 'A';               // 32
char upper = (char) ('g' - 32);    // 'G' (real code should use Character.toUpperCase)

char c = 'A';
c += 1;                            // 'B': compound assignment casts back to char
// c = c + 1;                      // compile error: c + 1 is an int

System.out.println('A' + 'B');      // 131: adding two chars gives an int
System.out.println("" + 'A' + 'B'); // AB
```

"Cast a `char` to `int` to get its ASCII code" only holds for the first 128 characters.

:::pitfall[An integer literal with a leading zero is octal]{level=junior}
`int code = 010;` prints `8`; `int month = 09;` doesn't compile, since 8 and 9 aren't octal digits. Identifier-like values (months typed as `08`, postal codes, branch codes) belong in a `String`.
:::

ASCII covers English letters, digits, punctuation and control characters, and is just the first 128 codes of **Unicode**. Unicode assigns a number (a *code point*, written like `U+0110` for Đ) to more than 150,000 characters across every writing system.

- Java stores strings as **UTF-16**: a `char` is one *UTF-16 code unit*, enough for characters from `U+0000` to `U+FFFF`. Anything beyond that, such as an emoji, takes two `char`s.
- When a string is written to a file or sent over the network it is encoded into bytes, usually **UTF-8**. In UTF-8 an ASCII character still takes exactly one byte, which is a big part of why UTF-8 became the universal default.

ASCII charts usually include octal (base 8) and hex (base 16) columns. Java can write integer literals in all four bases:

```java
int dec = 65;
int hex = 0x41;        // 0x prefix: base 16
int oct = 0101;        // leading zero: base 8
int bin = 0b1000001;   // 0b prefix: base 2 (Java 7+)
// all four equal 65, which is also 'A'

Integer.toHexString(65);    // "41"
Integer.toOctalString(65);  // "101"
Integer.toBinaryString(65); // "1000001"
```

Hex is the one you'll meet most at work, because each hex digit maps to exactly 4 bits: colours like `0xFF8800`, error codes, memory addresses in logs, hash values, and `\u0041` escapes in strings.

- A literal starting with `0` is base 8, so `010` is 8, not `10`. The leading zero of an identifier matters, and you never do arithmetic on them.
- `(int) 'Đ'` is 272, which isn't in any ASCII table.
- **Picture it:** a data type is a kind of cup; pour into a smaller one and whatever spills is gone, and Java says nothing.
::::

## 5. Working with AI

**Key idea:** AI writes numeric code that "works" on small sample data; type bugs only show at the edges, so check edge values and types at system boundaries.

**Hand to AI:** generate edge values for tests (`0`, `-1`, `Integer.MAX_VALUE`, `2⁵³`, the string `"08"`), move one module from `double` to `BigDecimal`, explain a long stack trace.

**Check yourself in AI-written code:**

- [ ] No `double`/`float` for money; search the repo for `double price`, `double amount`.
- [ ] `BigDecimal` is built from a string or `BigDecimal.valueOf`, not `new BigDecimal(0.1)`; compared with `compareTo`, not `equals`.
- [ ] Every `(int)` cast from a `long` has a reason; ids, sizes and durations use `Math.toIntExact`.
- [ ] Counters and totals are `long`; Java field types match column types (`BIGINT` ↔ `long`, `NUMERIC` ↔ `BigDecimal`).
- [ ] No unboxing of an `Integer` that can be `null` (`map.get`, nullable column, missing JSON field).
- [ ] Codes with a leading zero are `String`; large ids sent to a JavaScript frontend are strings.
- [ ] Tests use edge values, not just `1`, `2`, `3`.

**Sample prompt:**

```text
The code below computes an order total and saves it to the orders table (total NUMERIC(19,2), id BIGINT).
1. List every numeric variable, its Java type and the matching column type; flag mismatches.
2. Point out every place that can overflow, round wrongly or unbox null, with an input that triggers it.
3. Write JUnit tests with edge values: 0, negatives, Integer.MAX_VALUE, 0.1 + 0.2, null.
Don't change the code until I agree with the list.
```

## 6. Exercises for the AI era

**Key idea:** practise judgment about types: review AI-written code, choose how to store money, read an overflow incident.

### Exercise 1: Review a payment check written by AI

AI changed the cart total check, with the PR description "Switched to BigDecimal, so money is now exact". The test with cart `[100.00]` is red. Find two bugs.

```java
static boolean isPaidInFull(double[] prices, BigDecimal paid) {
    BigDecimal total = BigDecimal.ZERO;
    for (double p : prices) total = total.add(new BigDecimal(p));
    return total.equals(paid);   // paid = new BigDecimal("100.00")
}
```

::::deep[Solution to Exercise 1]
Two bugs:

1. `new BigDecimal(double)` copies the binary error verbatim: `new BigDecimal(0.1)` is `0.1000000000000000055511151231257827021181583404541015625`. Prices should enter the system as strings or `BigDecimal` from the start; if you must accept a `double`, use `BigDecimal.valueOf(p)` (goes through `Double.toString`, giving `0.1`).
2. `BigDecimal.equals` compares **scale** too: `new BigDecimal("2.0").equals(new BigDecimal("2.00"))` is `false`, while `compareTo` returns `0`. Compare amounts with `compareTo(...) == 0`.

Proving test: cart `[0.1, 0.2]` with `paid = new BigDecimal("0.30")` must return `true`. The fix:

```java
static boolean isPaidInFull(List<BigDecimal> prices, BigDecimal paid) {
    BigDecimal total = prices.stream().reduce(BigDecimal.ZERO, BigDecimal::add);
    return total.compareTo(paid) == 0;
}
```

"Exact" in the PR description is wrong because the input type is still `double`: precision is lost where the price is created.
::::

### Exercise 2: Choose how to store money

A shop sells domestically in VND and adds USD next year. AI offers two designs: (A) `long amountMinor` (dong, cents) plus `String currency`; (B) `BigDecimal amount` with a `NUMERIC(19,2)` column. Pick one for now, explain, then name what would change the choice.

::::deep[Solution to Exercise 2]
Both are correct; they differ in which operations are common.

| | (A) `long` minor units | (B) `BigDecimal` |
| --- | --- | --- |
| Add, subtract, compare | fast, no object allocation | slower, each operation allocates |
| Divide, percentages, interest | you round by hand and keep the convention yourself | `divide(x, scale, RoundingMode.HALF_UP)` is explicit |
| Multiple currencies | you must know the decimals: VND 0, USD 2, JPY 0, BHD 3 | scale per currency, but `NUMERIC(19,2)` fixes 2 decimals |
| JSON for JavaScript | integers below 2⁵³ are safe | better sent as strings |

Today it's VND only and mostly addition: pick (A), with the unit in the field name (`amountMinor`, `currency`). Switch to (B) once you have proportional splits, interest, multi-step percentage discounts or FX rates. Either way: **never** `double`, and round in exactly one place.
::::

### Exercise 3: Read an incident

Dashboard at 09:12: `total_views` of a hot post jumps from `2147483100` to `-2147483196`. The log says `ViewCounter.increment views=-2147483196`. The database column is `BIGINT`. Diagnose, say what you do in 15 minutes and how you fix the root cause.

::::deep[Solution to Exercise 3]
**Diagnosis:** the value passed `Integer.MAX_VALUE` (2,147,483,647) and wrapped to a negative. The database is `BIGINT`, so the bug is in Java: an `int views` field, or the addition done on `int` before assigning to a `long`.

**15 minutes:** hide negative values on the dashboard, stop writing negative values back to the database (or patch `views` with `views - Integer.MIN_VALUE * 2L` if it wrapped only once), tell the team.

**Root fix:** move the field and the addition to `long` (`long next = Math.addExact(current, delta)`, so a further overflow throws instead of wrapping silently), and increment in the database (`UPDATE post SET views = views + 1 WHERE id = ?`) instead of read, add, write back. Add a test with `Integer.MAX_VALUE - 1` plus 2. Check the read path too: the DTO sent to the frontend must be `long`.
::::

::::deep[Syntax drills 2.1–2.5 with solutions]
All solutions were run on JDK 21.

- **2.1.** Solve `ax + b = 0`; don't forget `a = 0`.
- **2.2.** Convert inches to centimeters (1 inch = 2.54 cm).
- **2.3.** Convert Celsius ↔ Fahrenheit: `C 40` gives `104`, `F 10` gives `-12.2`.
- **2.4.** Convert minutes into years, days, hours, minutes (a year is 365 days): 71 minutes is `0 years, 0 days, 1 hours, 11 minutes`.
- **2.5.** Compute the factorial n!.

**2.1.**

```java
static String solveLinear(double a, double b) {
    if (a == 0) return b == 0 ? "Infinitely many solutions" : "No solution";
    return "x = " + (-b / a);
}
```

**2.2.** `return inch * 2.54;`.

**2.3.**

```java
static double convertTemperature(char unit, double value) {
    return switch (Character.toUpperCase(unit)) {
        case 'C' -> value * 9 / 5 + 32;
        case 'F' -> (value - 32) * 5 / 9;
        default -> throw new IllegalArgumentException("Unit must be C or F: " + unit);
    };
}
```

**2.4.**

```java
static String formatMinutes(long totalMinutes) {
    long perDay = 24 * 60, perYear = 365 * perDay;
    long years = totalMinutes / perYear;
    long days = totalMinutes % perYear / perDay;
    long hours = totalMinutes % perDay / 60;
    long minutes = totalMinutes % 60;
    return "%d years, %d days, %d hours, %d minutes".formatted(years, days, hours, minutes);
}
```

The general pattern: `/` gives the whole number of the bigger unit, `%` gives what's left over. In real code, use `java.time.Duration.ofMinutes(n)`, which already has `toDaysPart()` and `toHoursPart()`.

**2.5.**

```java
static long factorial(int n) {
    if (n < 0 || n > 20) throw new IllegalArgumentException("n must be in [0, 20]");
    long result = 1;
    for (int i = 2; i <= n; i++) result *= i;
    return result;
}
```

`21!` no longer fits in a `long`. Beyond that, use `BigInteger`.
::::

::::deep[Syntax drills 2.7–2.11 with solutions]
- **2.7.** Convert a positive integer below 1000 to Roman numerals.
- **2.8.** Can three numbers be a triangle's sides? If so, its kind, perimeter and area.
- **2.9.** Check for a perfect number (equal to the sum of its proper divisors, e.g. 6 = 1 + 2 + 3).
- **2.10.** Solve the quadratic `ax² + bx + c = 0`.
- **2.11.** Withdraw an amount using as few banknotes as possible, with denominations 500, 200, 100, 20, 10, 5, 2 and 1.

**2.7.** A greedy walk over a value table that already contains the subtractive pairs such as 900 (CM) and 4 (IV):

```java
static String toRoman(int n) {
    if (n <= 0 || n >= 1000) throw new IllegalArgumentException("n must be in [1, 999]");
    int[] values = {900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1};
    String[] symbols = {"CM", "D", "CD", "C", "XC", "L", "XL", "X", "IX", "V", "IV", "I"};
    StringBuilder sb = new StringBuilder();
    for (int i = 0; i < values.length; i++) {
        while (n >= values[i]) { sb.append(symbols[i]); n -= values[i]; }
    }
    return sb.toString();   // 944 -> CMXLIV
}
```

**2.8.** Area comes from Heron's formula. Compare doubles with a tolerance `eps`, never with `==`.

```java
static String describeTriangle(double a, double b, double c) {
    if (a <= 0 || b <= 0 || c <= 0 || a + b <= c || a + c <= b || b + c <= a) return "Not a triangle";
    final double eps = 1e-9;
    double[] s = {a, b, c};
    java.util.Arrays.sort(s);
    boolean right = Math.abs(s[0] * s[0] + s[1] * s[1] - s[2] * s[2]) < eps;
    boolean equilateral = Math.abs(a - b) < eps && Math.abs(b - c) < eps;
    boolean isosceles = Math.abs(a - b) < eps || Math.abs(b - c) < eps || Math.abs(a - c) < eps;
    String kind = equilateral ? "equilateral" : isosceles ? (right ? "right isosceles" : "isosceles") : (right ? "right" : "scalene");
    double p = (a + b + c) / 2;
    double area = Math.sqrt(p * (p - a) * (p - b) * (p - c));
    return "%s, perimeter=%.2f, area=%.2f".formatted(kind, a + b + c, area);
}
```

**2.9.** Only go up to √n, adding both `d` and `n/d` each time you find a divisor:

```java
static boolean isPerfect(long n) {
    if (n < 2) return false;
    long sum = 1;
    for (long d = 2; d * d <= n; d++) {
        if (n % d == 0) {
            sum += d;
            if (d != n / d) sum += n / d;
        }
    }
    return sum == n;   // 6, 28, 496, 8128
}
```

O(√n) instead of O(n). For n around 10¹², that's 10⁶ versus 10¹² operations.

**2.10.**

```java
static String solveQuadratic(double a, double b, double c) {
    if (a == 0) return solveLinear(b, c);            // degenerates into a linear equation
    double delta = b * b - 4 * a * c;
    if (delta < 0) return "No real roots";
    if (delta == 0) return "Double root x = " + (-b / (2 * a));
    double sqrt = Math.sqrt(delta);
    return "x1 = " + (-b + sqrt) / (2 * a) + ", x2 = " + (-b - sqrt) / (2 * a);
}
```

**2.11.**

```java
static java.util.Map<Integer, Integer> withdraw(int amount) {
    int[] notes = {500, 200, 100, 20, 10, 5, 2, 1};
    var result = new java.util.LinkedHashMap<Integer, Integer>();
    for (int note : notes) {
        if (amount >= note) { result.put(note, amount / note); amount %= note; }
    }
    return result;   // 1288 -> {500=2, 200=1, 20=4, 5=1, 2=1, 1=1}, 10 notes in total
}
```

:::tradeoff[Greedy vs dynamic programming for making change]{level=mid}
Greedy (largest note first) is optimal for 500, 200, 100, 20, 10, 5, 2, 1 because this is a "canonical" coin system. For {1, 3, 4} and an amount of 6, greedy picks 4+1+1 (3 coins), the optimum is 3+3 (2 coins): you need dynamic programming.
:::
::::

::::deep[Drill 2.12 (build an order) with solution]
- **2.12. Build an order**: read the name, price and quantity of 3 products, then print the average price and the total. Money uses `BigDecimal`; read every value with `nextLine()` and parse it by hand to sidestep the `nextInt`/`nextLine` trap.

```java
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Scanner;

public class OrderDemo {
    public static void main(String[] args) {
        Scanner in = new Scanner(System.in);
        BigDecimal sumPrice = BigDecimal.ZERO, total = BigDecimal.ZERO;
        for (int i = 1; i <= 3; i++) {
            System.out.print("Product " + i + " name: ");
            String name = in.nextLine();
            System.out.print("Price: ");
            BigDecimal price = new BigDecimal(in.nextLine().trim());
            System.out.print("Quantity: ");
            int qty = Integer.parseInt(in.nextLine().trim());
            sumPrice = sumPrice.add(price);
            total = total.add(price.multiply(BigDecimal.valueOf(qty)));
            System.out.println("Added " + name);
        }
        System.out.println("Average price: " + sumPrice.divide(BigDecimal.valueOf(3), 2, RoundingMode.HALF_UP));
        System.out.println("Order total: " + total);
    }
}
```
::::

::::deep[Lab 01: reading from the keyboard and printing results, solution and notes]
The task:

1. Read a student's name and average score and print it as `"Eric" scored 9.6`.
2. Read the two sides of a rectangle and print its perimeter, area and shorter side.
3. Read the edge of a cube and print its volume.
```java
import java.util.Locale;
import java.util.Scanner;

public class Lab01 {
    // Read the whole line and parse it: avoids the nextDouble() + nextLine() trap, accepts "9,6" and "9.6"
    static double readNumber(Scanner in, String prompt, double min, double max) {
        while (true) {
            System.out.print(prompt);
            String raw = in.nextLine().trim().replace(',', '.');
            try {
                double value = Double.parseDouble(raw);
                if (value >= min && value <= max) return value;
            } catch (NumberFormatException ignored) {
                // fall through to the error message below
            }
            System.out.printf("Expected a number in [%s, %s], got \"%s\"%n", min, max, raw);
        }
    }

    static double perimeter(double length, double width) { return 2 * (length + width); }
    static double area(double length, double width)      { return length * width; }
    static double cubeVolume(double edge)                 { return edge * edge * edge; }

    public static void main(String[] args) {
        Scanner in = new Scanner(System.in);
        double minSide = 0.001, maxSide = 1_000_000;   // sides must be positive; the cap rejects absurd input

        // Task 1: name and average score
        System.out.print("Student name: ");
        String name = in.nextLine().strip();
        double score = readNumber(in, "Average score: ", 0, 10);
        System.out.printf(Locale.ROOT, "\"%s\" scored %.1f%n", name, score);

        // Task 2: rectangle
        double length = readNumber(in, "First side: ", minSide, maxSide);
        double width = readNumber(in, "Second side: ", minSide, maxSide);
        System.out.printf(Locale.ROOT, "Perimeter: %.2f%nArea: %.2f%nShorter side: %.2f%n",
                perimeter(length, width), area(length, width), Math.min(length, width));

        // Task 3: cube
        double edge = readNumber(in, "Cube edge: ", minSide, maxSide);
        System.out.printf(Locale.ROOT, "Volume: %.2f%n", cubeVolume(edge));
    }
}
```

The input `Eric`, `9,6`, `abc`, `4`, `-2`, `2.5`, `3` gives `"Eric" scored 9.6`, re-prompts on `abc` and `-2`, then prints `13.00`, `10.00`, `2.50` and `27.00`.

- The task hints at `Math.pow(edge, 3)`. That works, but `pow` is a general function for real exponents: slower, and it always returns a `double`. For a small integer exponent, `edge * edge * edge` is clearer and exact.
- `Locale.ROOT` keeps the decimal point. Without it, a machine with a Vietnamese locale prints `9,6`.
- What a senior would add:
  - keep the calculations pure (no I/O) so they can be unit-tested;
  - use `BigDecimal` if scores must be rounded by a formal rule;
  - always range-check user input rather than trusting it.
::::

## Remember

- [ ] Explain three ways a number goes wrong silently: overflow, floating-point error, narrowing casts.
- [ ] Pick the right `int`, `long`, `double`, `BigDecimal`, `String` for counters, ids, money and codes.
- [ ] Know that `Math.addExact` and `Math.toIntExact` turn silent overflow into an exception.
- [ ] Tell primitives (hold the value) from references (hold an address, can be `null`); know that unboxing `null` throws NPE.
- [ ] Check types at boundaries: Java ↔ database column ↔ JSON for JavaScript.
- [ ] Review AI-written numeric code with the checklist in section 5 and ask for edge-value tests.

References (checked November 2026): [JEP 358 Helpful NPEs](https://openjdk.org/jeps/358), [JDK 15 release notes](https://www.oracle.com/java/technologies/javase/15-relnote-issues.html), [JEP 286 `var`](https://openjdk.org/jeps/286), [JEP 456 unnamed variables](https://openjdk.org/jeps/456), [JEP 519](https://openjdk.org/jeps/519) and [JEP 534](https://openjdk.org/jeps/534) compact object headers, [Go spec: integer overflow](https://go.dev/ref/spec#Integer_overflow), [PostgreSQL numeric types](https://www.postgresql.org/docs/current/datatype-numeric.html).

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
