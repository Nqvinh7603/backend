---
title: "Java basics (part 1): the JVM, variables, data types, operators and branching"
description: "From Hello World to how the JVM runs your code, the 8 primitive types, casting, operators, if/switch, and the traps interviewers love to ask about."
date: 2026-11-17
area: java-core
level: junior
kind: concept
series: backend-fundamentals
tags: [jvm, primitive-types, type-casting, operators, switch-expression]
---

Before you write a Spring Boot service, a microservice or a batch job in Java, you need a solid grip on the foundations: how a Java program actually runs, where data lives in memory, and which calculations quietly go wrong. These topics look trivial, but a surprising number of "weird" production bugs, such as integer overflow, comparing `Integer`s with `==`, or money that is off by a cent, start right here.

This is part 1: Java and its tooling, variables and data types, operators, and conditionals. [Part 2](/en/posts/java-co-ban-phan-2) covers loops, methods, arrays and file I/O.

## 1. Programming languages and where Java fits

Software is just a sequence of instructions that tells a computer what to do. Languages come in three layers:

| Layer | What it looks like | Example |
| --- | --- | --- |
| Machine code | Raw bits the CPU executes directly; every CPU family has its own instruction set | `10110000 01100001` |
| Assembly | Human-readable names for machine instructions, but you still think in registers and memory addresses. An **assembler** translates it into machine code | `mov eax, 2` / `add eax, 3` |
| High-level languages | Close to natural language; you never think about registers | Java, Go, Python, C |

One correction to the usual story: "write once, run anywhere" is **not** a property of high-level languages in general. C code has to be recompiled for every OS and CPU architecture. Java gets portability from the **JVM**.

### How Java runs

```mermaid
flowchart LR
  A[Hello.java] -->|javac| B[Hello.class<br/>bytecode]
  B --> C[JVM]
  C --> D[Class loader<br/>+ verifier]
  D --> E[Interpreter]
  E -->|hot code| F[JIT compiler<br/>C1/C2]
  F --> G[Native machine code]
  E --> G
```

- `javac` compiles source code into **bytecode**, an intermediate instruction set that does not depend on any particular CPU.
- Each platform (Windows, macOS, Linux, ARM...) has its own JVM that loads and runs that bytecode. The JVM starts out interpreting; methods that run often ("hot spots") get compiled to native code by the **JIT**, which optimizes them based on how the program actually behaves. That is why Java "starts slow and gets fast", and why people talk about *warm-up* when benchmarking.
- Since Java 11 you can run `java Hello.java` directly, without calling `javac` first (for single-file programs).

### JDK, JRE, JVM

| Component | Contents | Who needs it |
| --- | --- | --- |
| JVM | The virtual machine: class loader, garbage collector (GC), JIT | Bundled in the JRE/JDK |
| JRE | JVM + the standard library (`java.lang`, `java.util`...) | Anyone running an app |
| JDK | JRE + development tools: `javac`, `jar`, `jshell`, `jdb`, `jcmd`, `jfr`... | Developers |

Since Java 11, Oracle no longer ships a separate JRE. To get a slim runtime for deployment, build one with `jlink` or use a JRE image such as Eclipse Temurin's.

### Why Java for the backend

- A huge ecosystem: Spring, Hibernate, Kafka clients, testing libraries...
- Almost 30 years of JVM engineering: modern GCs (G1, ZGC), the JIT, and observability tools (JFR, JMC).
- Static typing, so refactoring a large codebase is safer and IDE support is excellent.
- Strong backward compatibility, wide enterprise adoption and plenty of jobs.
- Java was created in 1995 at Sun Microsystems; Oracle acquired Sun in 2010. The open-source OpenJDK is rebuilt by many vendors: Temurin, Corretto, Zulu, and others.

**Outdated slide content:** the slides say "the latest JDK is 22". Java ships a release every six months and an LTS release every two years: 17 (2021), 21 (2023), 25 (2025). For new projects, pick the latest LTS (21 or 25). The slides also call Java "purely object-oriented". It isn't: its 8 primitive types are not objects.

### Tooling

- IDE: IntelliJ IDEA. JetBrains merged the Community and Ultimate editions into a single distribution: the core is free and advanced features are paid. IntelliJ can download a JDK for you (File → Project Structure → SDK), but the IDE is not a replacement for a JDK.
- If you juggle several JDKs, use SDKMAN!, jenv or asdf.
- Check your setup with `java -version` and `javac -version`.

## 2. Hello World and the minimum syntax

```java
public class Greeting {
    public static void main(String[] args) {
        // Print a line, then a newline
        System.out.println("Hello, backend!");
        /* print does not add a newline */
        System.out.print("Two plus three = ");
        System.out.println(2 + 3);
    }
}
```

- `public class Greeting`: a file can contain at most one `public` top-level class, and the file name must match it (`Greeting.java`).
- `public static void main(String[] args)`: the program's entry point. It has to be `static` because the JVM calls it before any object exists.
- `print` prints without a line break, `println` adds one. String literals go in `"..."` and every statement ends with `;`.
- Comments: `//` for one line, `/* ... */` for several lines, `/** ... */` for Javadoc.
- Arithmetic operators: `+ - * / %`. **The first trap:** dividing two integers gives an integer and the fraction is simply dropped: `7 / 2 == 3`. If either operand is floating-point, the result is too: `7.0 / 2 == 3.5`.

:::til[Java 25 compact source files]{level=junior}
Since Java 25, a small program can be written as `void main() { IO.println("Hi"); }` (compact source files). Production code still uses full classes with `public static void main(String[] args)`.
:::

### Three kinds of errors

| Kind | When it shows up | Example |
| --- | --- | --- |
| Syntax (compile) error | When `javac` compiles | A missing `;`, a misspelled variable name |
| Runtime error (exception) | While the program runs | `1 / 0` throws `ArithmeticException`, dereferencing `null` throws `NullPointerException` |
| Logic error | Never reported; the output is simply wrong | Using integer `/` to compute an average |

Logic errors are the most dangerous because nothing warns you. Unit tests that cover edge cases are the cure.

:::pitfall[`1 / 0` throws but `1.0 / 0` returns `Infinity`]{level=junior}
Integer `1 / 0` throws, but `1.0 / 0` gives `Infinity` and `0.0 / 0` gives `NaN`. Floating-point arithmetic follows IEEE 754 and never throws.
:::

## 3. Variables and data types

A **variable** is a name bound to a piece of memory whose value can change while the program runs. A **data type** decides how big that memory is and which operations are allowed on it. Think of it as sorting containers: the box for whole numbers is not the box for text.

### The 8 primitive types

| Type | Size | Range / precision | Default (as a field) |
| --- | --- | --- | --- |
| `byte` | 8 bits | -128 … 127 | `0` |
| `short` | 16 bits | -32,768 … 32,767 | `0` |
| `int` | 32 bits | about ±2.1 billion (-2³¹ … 2³¹-1) | `0` |
| `long` | 64 bits | about ±9.2 × 10¹⁸ | `0L` |
| `float` | 32 bits | about 6–7 significant digits | `0.0f` |
| `double` | 64 bits | about 15–16 significant digits | `0.0` |
| `char` | 16 bits | one UTF-16 code unit, `'\u0000'` to `'￿'` | `'\u0000'` |
| `boolean` | not specified | `true` / `false` | `false` |

:::pitfall[Common misconceptions about Java primitive types]{level=junior}
A few things the slides get slightly wrong:

- `boolean` is **not 1 bit**. The JVM specification leaves its size open. In practice HotSpot uses one byte per element of a `boolean[]` and treats a boolean on the stack as an `int`.
- Default values apply only to object **fields** and array elements. **Local variables have no default**: reading one before assigning it is a compile error.
- `'\u0000'` is the NUL character, not an "empty character". Java has no `''` literal.
- A `char` is not always one user-visible character. The emoji 😀 takes two `char`s (a surrogate pair), so `"😀".length() == 2`.
:::

`String` is **not** a primitive. It is an immutable class; more on that in [OOP part 2](/en/posts/lap-trinh-huong-doi-tuong-phan-2).

### Where primitives and references live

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

A local primitive variable holds the value itself. A reference variable holds only the *address* of an object on the heap. Keep this picture in mind and it becomes obvious why passing an array to a method lets the method change it while passing an `int` doesn't (see part 2).

### Declaration, initialization, `var`, `final`

```java
int quantity;            // declaration: reserve memory for an int
quantity = 3;            // initialization/assignment: put a value into it
double price = 19.99;    // both at once

var total = price * quantity;   // Java 10+: the compiler infers double
final int MAX_ITEMS = 100;      // can be assigned exactly once

long population = 8_100_000_000L;  // needs the L suffix, otherwise it is an int literal and too big
float ratio = 0.75f;               // 0.75 is a double literal by default; f makes it a float
```

Think of a cup: declaring is grabbing an empty cup of the right kind, initializing is pouring the drink in. Pour something that doesn't fit (assign `"abc"` to an `int`) and the compiler stops you right away.

:::tradeoff[When to use `var`]{level=junior}
`var` is still static typing; you just don't spell the type out. Use it when the right-hand side makes the type obvious (`var users = new ArrayList<User>()`), and avoid it when the right-hand side is a method call whose return type the reader can't guess.
:::

### Naming

Java conventions (enforced by tools like Checkstyle and Sonar):

| Kind | Convention | Example |
| --- | --- | --- |
| Variables, methods | `camelCase` | `orderTotal`, `findById()` |
| Classes, interfaces, records, enums | `PascalCase` | `OrderService` |
| Constants (`static final`) | `UPPER_SNAKE_CASE` | `MAX_RETRY` |
| Packages | lowercase, reversed domain | `com.vinhnq.billing` |

The slides list `snake_case` as an option for variable names. It is legal syntax but **not** Java convention. When you see `snake_case` in Java code, it usually mirrors a database column or a JSON field.

### Casting

```mermaid
flowchart LR
  byte --> short --> int --> long --> float --> double
  char --> int
```

- **Implicit (widening) conversion:** follows the arrows and happens automatically. Note that `long → float` and `int → float` are automatic but **can lose precision**, because a `float` only has about 24 bits of mantissa.
- **Explicit (narrowing) conversion:** goes against the arrows and requires `(type)`. It can lose data **without any warning**.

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
In production, use `Math.toIntExact` wherever a `long` is narrowed to an `int` (ids, sizes, time units). For money, **don't use `double`**; use `BigDecimal` or store integers in the smallest currency unit. `0.1 + 0.2` is `0.30000000000000004`.
:::

### Bits, bytes and binary

- 1 byte = 8 bits. Lowercase `b` means bit, uppercase `B` means byte. A 100 Mbps link moves 100 megabits per second, roughly 12.5 MB per second.
- SI prefix: 1 KB = 1000 B. Binary prefix: 1 KiB = 1024 B. RAM and the JVM's `-Xmx512m` use powers of 1024. The slides only mention 1 KB = 1000 B, which is half the story.

**Binary to decimal:** multiply each bit by the power of two for its position (counting from the right, starting at 0) and add them up.
`1101₂ = 1·2³ + 1·2² + 0·2¹ + 1·2⁰ = 8 + 4 + 0 + 1 = 13`.

**Decimal to binary:** keep dividing by 2, write down the remainders, and read them from bottom to top.
`13 → 6 r1 → 3 r0 → 1 r1 → 0 r1`, read backwards: `1101`.

:::pitfall[`Integer.MAX_VALUE + 1` wraps to `MIN_VALUE` silently]{level=junior}
Negative numbers use **two's complement**: flip all the bits and add 1. That is why `Integer.MAX_VALUE + 1 == Integer.MIN_VALUE`: overflow wraps around instead of throwing. The JDK gives you `Integer.toBinaryString`, `Integer.parseInt("1101", 2)` and `Integer.toHexString`.
:::

## 4. Operators

### Arithmetic and assignment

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

Compound assignment includes a hidden cast: `short s = 1; s += 5;` compiles, but `s = s + 5;` doesn't, because `s + 5` is an `int`. In arithmetic, `byte`, `short` and `char` are always promoted to `int` first.

### Comparison and logic

| Operator | Meaning |
| --- | --- |
| `==`, `!=` | equal, not equal |
| `>`, `>=`, `<`, `<=` | greater, greater or equal, less, less or equal |
| `&&` | AND, **short-circuits**: if the left side is `false`, the right side is never evaluated |
| `\|\|` | OR, short-circuits: if the left side is `true`, the right side is never evaluated |
| `!` | NOT |

```java
int score = 72;
boolean passed = score >= 50;                 // true
boolean excellent = score >= 90 && passed;    // false
boolean retry = !passed || score < 75;        // true

// Short-circuiting protects you from a NullPointerException:
if (user != null && user.isActive()) { ... }
```

:::pitfall[`==` on `Integer` only works inside the -128..127 cache]{level=junior}
For **objects**, `==` compares *addresses* and `equals()` compares *contents*. A classic interview question:

```java
Integer x = 127, y = 127;
x == y;          // true: the Integer cache holds -128 to 127
Integer m = 128, n = 128;
m == n;          // false: two different objects
m.equals(n);     // true
```
:::

### Increment and decrement: prefix vs postfix

| Expression (start with `a = 5`) | Order of operations | Result |
| --- | --- | --- |
| `b = a++` | assign `b = a` first, then increment `a` | `b = 5`, `a = 6` |
| `b = ++a` | increment `a` first, then assign | `a = 6`, `b = 6` |
| `b = a--` | assign first, then decrement | `b = 5`, `a = 4` |
| `b = --a` | decrement first, then assign | `a = 4`, `b = 4` |

On their own (`a++;` or `++a;`), both forms do the same thing. **One of the slide comments is wrong:** the example `g = f--` is annotated as "f = f - 1; g = f". It is really `g = f;` followed by `f = f - 1` (the printed output, `g : 2, f : 1`, is the correct one). A popular puzzle: after `int x = 5; x = x++;`, `x` is still `5`, because the old value is computed first, `x` becomes 6, and then the old value is written back into `x`.

:::pitfall[`i++` is not atomic]{level=mid}
`i++` is **not atomic**. It is three steps: read, add, write. If several threads run `count++` concurrently, some increments get lost. On a backend, a shared counter needs `AtomicInteger`/`LongAdder` or a lock.
:::

### Ternary, `instanceof` and bitwise operators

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

Bitwise operators show up in permission bitmasks, feature flags, hash functions (`HashMap` spreads hashes with `h ^ (h >>> 16)`), and the power-of-two check `(n & (n - 1)) == 0`.

### Precedence (simplified)

`()` > postfix `a++` > prefix `++a`, `!`, casts > `* / %` > `+ -` > `<< >>` > `< > instanceof` > `== !=` > `&` > `^` > `|` > `&&` > `||` > `?:` > `=`, `+=`...

When in doubt, add parentheses. A favorite trick question: `"" + 1 + 2` is `"12"` but `1 + 2 + ""` is `"3"`, because `+` is evaluated left to right.

## 5. Branching

### if / else if / else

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

Conditions are checked from top to bottom and **only one branch** runs. Real code often uses *guard clauses*, returning or throwing early on invalid input so the main logic is not buried in nested `if`s:

```java
static BigDecimal discount(Order order) {
    if (order == null) throw new IllegalArgumentException("order is required");
    if (!order.isPaid()) return BigDecimal.ZERO;
    // the main logic is not nested inside any if
    return order.total().multiply(new BigDecimal("0.05"));
}
```

### The ternary operator

Use it for a short choice between two values. Don't nest ternaries; they become unreadable fast.

:::pitfall[A ternary mixing `int` and `Integer` can throw `NullPointerException`]{level=mid}
`Integer v = flag ? 1 : nullableInteger;` can throw a `NullPointerException`, because the expression is unboxed to `int` before being boxed again.
:::

### switch: classic and modern

The classic form needs a `break` in every case. Forget one and execution *falls through* into the next case:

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

**Switch expressions (Java 14+)** use arrows, never fall through, produce a value, and must be exhaustive over enums and sealed types:

```java
String dayName = switch (day) {
    case 1 -> "Sunday";
    case 2, 3, 4, 5, 6, 7 -> "Weekday " + day;
    default -> throw new IllegalArgumentException("Invalid day: " + day);
};
```

:::til[Pattern matching for switch (Java 21)]{level=mid}
**Pattern matching for switch (Java 21)** lets you switch on types, with `when` guards:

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

Types you can switch on: `byte`, `short`, `char`, `int` and their wrappers, `String`, enums, and since Java 21 any reference type (with patterns). `long`, `float`, `double` and `boolean` **can't** be used in a classic switch. The slides list "var" among the supported types, but `var` is not a type; it is only a variable whose type is inferred as one of the types above. `case` labels must be compile-time constants.

:::tradeoff[`if`/`else if` vs `switch`]{level=junior}
| | if / else if | switch |
| --- | --- | --- |
| Condition | Any boolean expression, including ranges | Matches specific values (or patterns in Java 21) |
| Types | Anything | Restricted as above |
| Branches executed | Exactly one | One, or several if you forget `break` (classic form) |
| Exhaustiveness check | No | Yes, for switch expressions over enums/sealed types |

When an `if`/`switch` chain on some "kind" keeps growing, that is usually a sign to switch to **polymorphism** (see the [OOP post](/en/posts/lap-trinh-huong-doi-tuong)) or a `Map<Key, Handler>`.
:::

## Exercises

Each prompt below is a short paraphrase. All solutions were run on JDK 21.

### Group 1: print statements and expressions only (Intro session)

These exercises **forbid variables and loops**; you only print the results of expressions.

**1.1. Print three welcome lines** (about Java, computer science and programming): three `System.out.println` calls.

**1.2. Print a character pattern** and **1.3. print a table of numbers.** The original pattern is an image in the slides, so I picked my own: a letter "J" drawn with `*` and an `n, n², n³` table.

```java
System.out.println("    J");
System.out.println("    J");
System.out.println("J   J");
System.out.println(" JJJ ");

System.out.printf("%-4s%-6s%-6s%n", "n", "n^2", "n^3");
System.out.printf("%-4d%-6d%-6d%n", 1, 1 * 1, 1 * 1 * 1);
System.out.printf("%-4d%-6d%-6d%n", 2, 2 * 2, 2 * 2 * 2);
System.out.printf("%-4d%-6d%-6d%n", 3, 3 * 3, 3 * 3 * 3);
```

`%-4d` means left-aligned in a 4-character column. Let `printf` line up the columns instead of counting spaces by hand.

**1.4–1.5. Perimeter and area of a circle (r = 5.5 cm) and a rectangle (4.5 × 7.9 cm).**

```java
System.out.println("Circle perimeter: " + 2 * Math.PI * 5.5);    // 34.557...
System.out.println("Circle area: " + Math.PI * 5.5 * 5.5);       // 95.033...
System.out.println("Rectangle perimeter: " + 2 * (4.5 + 7.9));   // 24.8
System.out.printf("Rectangle area: %.2f%n", 4.5 * 7.9);          // 35.55
```

Use `Math.PI` rather than `3.14`. Printing `4.5 * 7.9` directly gives `35.550000000000004`, because binary floating point can't represent 0.1 exactly. Format the output with `%.2f`.

**1.6. Sum 1 + 2 + … + 1,000,000.** No loops allowed, so use Gauss's formula `n(n+1)/2`:

```java
System.out.println(1_000_000L * (1_000_000L + 1) / 2); // 500000500000
System.out.println(1_000_000 * (1_000_000 + 1) / 2);   // -363189984: int overflow!
```

This is a lesson in **overflow**: multiplying two `int`s gives an `int`, and the result wraps around silently. Make one operand a `long` and the whole calculation is done in `long`.

**1.7. A runner covers 14 km in 45 minutes 30 seconds. Print the average speed in miles per hour (1 mile = 1.6 km).**

```java
System.out.println((14 / 1.6) / ((45 * 60 + 30) / 3600.0)); // ≈ 11.54 mph
```

**1.8. A runner covers 24 miles in 1 hour 40 minutes 35 seconds. Print the average speed in km/h.**

```java
System.out.println((24 * 1.6) / ((1 * 3600 + 40 * 60 + 35) / 3600.0)); // ≈ 22.91 km/h
```

Note the `3600.0`: with `3600`, dividing seconds by it would be integer division and give 0 or 1.

**1.9. Population forecast for the next five years.** Assume one birth every 7 seconds, one death every 13 seconds, one new immigrant every 45 seconds, a current population of 312,032,486, and 365 days per year.

```java
// seconds per year = 365 * 24 * 60 * 60 = 31_536_000
System.out.println(312_032_486L + 31_536_000L * 1 / 7 - 31_536_000L * 1 / 13 + 31_536_000L * 1 / 45);
System.out.println(312_032_486L + 31_536_000L * 2 / 7 - 31_536_000L * 2 / 13 + 31_536_000L * 2 / 45);
// ... and the same for years 3, 4, 5. Year 1 gives 314812582, year 5 gives 325932970
```

Compute each year from the *total number of seconds*. Taking one year's growth and multiplying it by five lets the integer-division error accumulate.

**1.10. Solve a 2×2 linear system with Cramer's rule.** For `ax + by = e`, `cx + dy = f` with `ad − bc ≠ 0`: `x = (ed − bf)/(ad − bc)` and `y = (af − ec)/(ad − bc)`. I picked the system `2x + 3y = 8`, `5x − y = 3`:

```java
System.out.println("x = " + (8.0 * -1 - 3 * 3) / (2 * -1 - 3 * 5));  // 1.0
System.out.println("y = " + (2.0 * 3 - 5 * 8) / (2 * -1 - 3 * 5));   // 2.0
```

### Group 2: variables and data types

**2.1. Solve the linear equation `ax + b = 0`.** Don't forget the `a = 0` case; it is the one people miss:

```java
static String solveLinear(double a, double b) {
    if (a == 0) return b == 0 ? "Infinitely many solutions" : "No solution";
    return "x = " + (-b / a);
}
```

**2.2. Convert inches to centimeters** (1 inch = 2.54 cm): `return inch * 2.54;`.

**2.3. Convert Celsius ↔ Fahrenheit.** The input is the current unit plus a value, e.g. `C 40` gives `104` and `F 10` gives `-12.2`.

```java
static double convertTemperature(char unit, double value) {
    return switch (Character.toUpperCase(unit)) {
        case 'C' -> value * 9 / 5 + 32;
        case 'F' -> (value - 32) * 5 / 9;
        default -> throw new IllegalArgumentException("Unit must be C or F: " + unit);
    };
}
```

**2.4. Convert a number of minutes into years, days, hours and minutes** (a year is 365 days). For example, 71 minutes is `0 years, 0 days, 1 hours, 11 minutes`.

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

The general pattern is `/` for the whole number of the bigger unit and `%` for what's left over. In real code, use `java.time.Duration.ofMinutes(n)`, which already has `toDaysPart()` and `toHoursPart()`.

**2.5. Factorial n!**

```java
static long factorial(int n) {
    if (n < 0 || n > 20) throw new IllegalArgumentException("n must be in [0, 20]");
    long result = 1;
    for (int i = 2; i <= n; i++) result *= i;
    return result;
}
```

`21!` no longer fits in a `long`. Beyond that, use `BigInteger`.

**2.6. Convert decimal ↔ binary**, using the "divide by 2, keep the remainder" and "multiply by 2, add the bit" algorithms from the theory section:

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

**2.7. Convert a positive integer below 1000 to Roman numerals.** A greedy walk over a value table that already contains the subtractive pairs such as 900 (CM) and 4 (IV):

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

**2.8. Check whether three numbers can be the sides of a triangle; if so, classify it and compute its perimeter and area.** Area comes from Heron's formula. Compare doubles with a tolerance `eps`, never with `==`.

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

**2.9. Perfect numbers.** A perfect number equals the sum of its proper divisors, e.g. 6 = 1 + 2 + 3. You only need to go up to √n, adding both `d` and `n/d` each time you find a divisor:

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

That is O(√n) instead of O(n). For n around 10¹², it is the difference between 10⁶ and 10¹² operations.

**2.10. Solve the quadratic `ax² + bx + c = 0`.**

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

**2.11. Withdraw an amount using as few banknotes as possible**, with denominations 500, 200, 100, 20, 10, 5, 2 and 1.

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
Withdrawing cash greedily with denominations 500, 200, 100, 20, 10, 5, 2, 1 (take as many of the largest note as possible, then move down) is optimal because this is a "canonical" coin system. For arbitrary denominations, say {1, 3, 4} and an amount of 6, greedy picks 4+1+1 (3 coins) while the optimum is 3+3 (2 coins); you'd need dynamic programming.
:::

**2.12. Build an order** (only in the second copy of the slides): read the name, price and quantity of 3 products, then print the average price and the order total.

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

Money uses `BigDecimal`, and every value is read with `nextLine()` and parsed by hand, which sidesteps the `nextInt`/`nextLine` trap explained in [part 2](/en/posts/java-co-ban-phan-2).

### Group 3: operators and conditions

**3.1. Declare a `String` and print it:** `String course = "Backend"; System.out.println(course);`.

**3.2. Say whether an integer is even or odd and whether it is positive or negative, one conclusion per line.**

```java
static String describeNumber(int n) {
    String parity = n % 2 == 0 ? "even" : "odd";    // use n % 2 != 0 for odd; n % 2 == 1 fails for negatives
    String sign = n > 0 ? "positive" : n < 0 ? "negative" : "zero";
    return parity + "\n" + sign;
}
```

The trap: `-7 % 2 == -1`, not `1`, so checking `n % 2 == 1` breaks for negative numbers.

**3.3. Print the sum, difference, product and quotient of two integers; the division needs a cast and a zero check.**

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

**3.4. Compare two numbers:** `Integer.compare(a, b)` returns a negative number, 0 or a positive number; then use `if/else if/else` to print "a is larger", "b is larger" or "they are equal".

**3.5. Perimeter and area of a rectangle with sides a and b:** `2 * (a + b)` and `a * b`. Validate `a > 0 && b > 0` first.

**3.6. Can three real numbers form a triangle (print YES/NO)?**

```java
static boolean isTriangle(double a, double b, double c) {
    return a > 0 && b > 0 && c > 0 && a + b > c && a + c > b && b + c > a;
}
System.out.println(isTriangle(3, 4, 5) ? "YES" : "NO");
```

## Interview questions

### Junior

:::interview[What is the difference between the JDK, the JRE and the JVM?]{level=junior}
The JVM is the virtual machine that runs bytecode. The JRE is the JVM plus the standard library, which is enough to run applications. The JDK is the JRE plus development tools (`javac`, `jar`, `jshell`, `jcmd`...). Developers install the JDK; production servers only need a runtime, which you can build with `jlink`.
:::

:::interview[Why is Java called "write once, run anywhere"?]{level=junior}
`javac` produces platform-independent bytecode, and every OS/CPU combination has its own JVM that runs it. You package your app once (as a JAR) and it runs on any machine with a compatible JVM.
:::

:::interview[What are Java's 8 primitive types? Is String one of them?]{level=junior}
`byte, short, int, long, float, double, char, boolean`. `String` is an immutable class (a reference type); the compiler just gives it special support for `"..."` literals and the `+` operator.
:::

:::interview[What are `7 / 2`, `7 % -2` and `-7 / 2`?]{level=junior}
`3`, `1` and `-3`. Integer division truncates toward zero, and the remainder takes the sign of the dividend. For a remainder that is never negative, use `Math.floorMod`.
:::

:::interview[What is the difference between `a++` and `++a`?]{level=junior}
Both add 1 to `a`. `a++` evaluates to the value *before* the increment, `++a` to the value *after* it. The difference only matters when they are part of a larger expression, such as `b = a++`.
:::

### Mid

:::interview[What is the difference between implicit and explicit casting? Give an example of data loss.]{level=mid}
Implicit (widening) casts go from a narrower to a wider type and happen automatically. Explicit (narrowing) casts go the other way and need `(type)`. Examples: `(byte) 200 == -56` (only the low 8 bits survive) and `(int) 3.99 == 3` (truncation). Even the implicit `long → float` conversion can lose precision.
:::

:::interview[Why is `0.1 + 0.2 != 0.3`? How do you handle money?]{level=mid}
`double` is IEEE 754 binary floating point, and 0.1 has no exact binary representation. For money, use `BigDecimal` (created from a `String`, with an explicit `RoundingMode`), or store a `long` in the smallest currency unit (cents, đồng).
:::

:::interview[`Integer a = 128, b = 128; a == b`: what does it return, and why?]{level=mid}
`false`. Autoboxing calls `Integer.valueOf`, which only caches -128 to 127. For 128 you get two distinct objects, and `==` compares references. Always compare wrappers with `equals` (or `Objects.equals`).
:::

:::interview[What do switch expressions (Java 14+) improve over the classic switch?]{level=mid}
No fall-through, they produce a value, several labels can share a case with commas, and the compiler checks exhaustiveness for enums and sealed types. Java 21 adds pattern matching and `when` guards.
:::

:::interview[Does `short s = 1; s = s + 1;` compile? What about `s += 1`?]{level=mid}
`s = s + 1` doesn't compile, because `s + 1` is an `int` and won't narrow to `short` on its own. `s += 1` compiles, because compound assignment includes an implicit cast back to the left-hand type.
:::

### Senior

:::interview[Does integer overflow throw an exception? How do you guard against it in production code?]{level=senior}
No. Integers are stored in two's complement, so overflow silently wraps (`Integer.MAX_VALUE + 1 == Integer.MIN_VALUE`). Guards: `Math.addExact`, `multiplyExact` and `toIntExact` throw `ArithmeticException`; use `long` for money, counters and timestamps; use `BigInteger` when there's no known bound. A classic bug is the binary-search midpoint `(lo + hi) / 2`; write `lo + (hi - lo) / 2` or `(lo + hi) >>> 1` instead.
:::

:::interview[What is the JIT, and how does it affect benchmarks and service startup?]{level=senior}
The JVM interprets bytecode at first, counts how often each method runs, and compiles hot methods to native code (C1 for quick compilation, C2 for deeper optimization, with inlining and escape analysis). That is why a service is noticeably slower for its first few seconds. Benchmarks need a warm-up phase (use JMH), and deployments benefit from readiness probes or warm-up traffic. For faster startup, look at CDS/AppCDS, GraalVM native images or CRaC.
:::

:::interview[Is `count++` on a field shared between threads safe?]{level=senior}
No. It is a read, an add and a write; interleaved threads lose updates (a race condition). `volatile` only guarantees visibility, not atomicity. Use `AtomicInteger.incrementAndGet()`, `LongAdder` for heavy write contention, or `synchronized`.
:::

:::interview[An `if/else` or `switch` chain on some "type" keeps growing. How would you refactor it?]{level=senior}
It depends: move to polymorphism (one class per type implementing a shared interface, following the Open/Closed Principle); use a `Map<Type, Handler>` or a Strategy that Spring injects as a `List<Handler>`; or use a sealed interface with pattern-matching switch so the compiler enforces exhaustiveness. Each option aims for the same thing: adding a new type should not require editing existing code.
:::

## Useful phrases for interviews

- "Java compiles to **bytecode**, and the JVM's **JIT** turns hot paths into native code at runtime, which is why we warm services up before taking traffic."
- "I **never use `double` for money**; I use `BigDecimal` with an explicit rounding mode, or store minor units as a `long`."
- "Narrowing casts can **silently lose data**, so where it matters I use `Math.toIntExact` and let it fail fast."
- "**Overflow wraps around silently** in Java, so for anything that can grow, such as counters or totals, I pick `long` or the `*Exact` methods."
- "For objects, `==` checks **identity** while `equals` checks **logical equality**, which is why comparing `Integer`s with `==` breaks above 127."
- "I prefer **guard clauses** over deeply nested conditionals; they keep the happy path flat and readable."
- "With **switch expressions over sealed types**, the compiler tells me when I've forgotten a case."
- "`count++` isn't atomic; under concurrency I'd use an `AtomicInteger` or a `LongAdder`."

---

Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.
