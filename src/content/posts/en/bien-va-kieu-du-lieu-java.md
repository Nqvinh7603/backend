---
title: "Java basics: variables, data types and casting"
description: "The 8 primitive types, primitives vs references in memory, wrapper classes, naming rules, casting and overflow."
date: 2026-11-17
area: java-core
level: junior
kind: concept
series: backend-fundamentals
tags: [primitive-types, type-casting, wrapper-classes, autoboxing, integer-overflow]
---

> **Java basics** series: [1. JVM and JDK](/en/posts/java-co-ban) · [2. Hello World and the three kinds of errors](/en/posts/hello-world-va-ba-loai-loi-java) · **3. Variables and types** · [4. Operators and branching](/en/posts/toan-tu-va-re-nhanh-java) · [5. Loops and methods](/en/posts/java-co-ban-phan-2) · [6. Arrays and strings](/en/posts/mang-va-chuoi-java)

Picking the wrong data type causes some of the hardest bugs to spot: overflow that raises no error, money in `double` that drifts by a cent, casts that silently drop data. After this post you can pick the right type, say where primitives and references live in memory, and cast without losing data. Read [the JVM post](/en/posts/java-co-ban) and [Hello World](/en/posts/hello-world-va-ba-loai-loi-java) first; binary and two's complement come next, in [operators and branching](/en/posts/toan-tu-va-re-nhanh-java).

:::summary
- 8 primitive types: `byte, short, int, long, float, double, char, boolean`; `String` is a class.
- A primitive variable holds the value; a reference only holds an object's address on the heap.
- Wrappers (`Integer`...) work with collections and `null`; unboxing `null` throws `NullPointerException`.
- Narrowing casts (`(int) 3.99`, `(byte) 200`) lose data without warning; use `Math.toIntExact`.
- A `char` is a 16-bit number: `'7' - '0'` is 7; a literal starting with `0` is octal.
- Trap #1: never use `double` for money (`0.1 + 0.2 = 0.30000000000000004`); use `BigDecimal` or a `long`.

**Picture it:** a data type is a kind of cup; pour into a smaller one and whatever spills is gone, and Java says nothing.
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

## 1. Variables and data types

**Key idea:** a type decides how big a variable's memory is and which operations are allowed on it.

### The 8 primitive types

**Key idea:** knowing the range of `int` (±2.1 billion) and the precision of `float`/`double` covers most decisions.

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

::::deep[Primitive type details]
- Six numeric types (four integer, two floating-point), plus `char` and `boolean`.
- The JVM specification leaves the size of `boolean` open.
- Defaults exist only for **fields** and array elements.
- `'\u0000'` is the NUL character, not an "empty character". Java has no `''` literal.
- `float`/`double` are precise to 6–7 / 15 **significant digits** (counted from the first non-zero digit), not "decimal places": `0.123456789f` becomes `0.12345679`, `1234.56789f` becomes `1234.5679`.
- A surrogate pair is two UTF-16 units joined together; a `char` is not always one user-visible character.
- Immutable: it can't be changed once created.
::::

### Primitives and references in memory

**Key idea:** a local primitive holds its value on the stack; a reference only holds the *address* of an object on the heap.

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

### Why separate primitives from references

**Key idea:** performance: an `int` is 4 bytes right in the variable, an object needs a header, a reference and an extra memory load.

| | Primitive | Reference |
| --- | --- | --- |
| Includes | The 8 types above | `String`, `Object`, arrays (`int[]` is an object too), `List`, `Map`, `Set`, your own classes |
| Cost | No methods, no `null`, no direct use with generics | A header of roughly 12–16 bytes + a reference |

### Wrapper classes, boxing and unboxing

**Key idea:** every primitive has a "wrapper" class for places that only accept objects; the compiler converts back and forth.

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

::::deep[The eight wrapper pairs, the NPE message and the Integer cache]
- The eight pairs: `byte → Byte`, `short → Short`, `int → Integer`, `long → Long`, `float → Float`, `double → Double`, `char → Character`, `boolean → Boolean`.
- Since Java 14 the message says exactly that: `Cannot invoke "java.lang.Integer.intValue()" because the return value of "java.util.Map.get(Object)" is null`.
- The `Integer` cache and the other wrapper traps are in [wrapper classes, BigDecimal and String](/en/posts/wrapper-bigdecimal-va-string).
::::

### Declaration, initialization, `var`, `final`

**Key idea:** declaring reserves memory, initializing puts a value in; `var` lets the compiler infer the type, `final` allows one assignment.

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

### Naming

**Key idea:** break a rule and it won't compile; break a convention and it runs, but Checkstyle or Sonar flags it.

| Kind | Convention | Example |
| --- | --- | --- |
| Variables, methods | `camelCase` | `orderTotal`, `findById()` |
| Classes, interfaces, records, enums | `PascalCase` | `OrderService` |
| Constants (`static final`) | `UPPER_SNAKE_CASE` | `MAX_RETRY` |
| Packages | lowercase, reversed domain | `com.vinhnq.billing` |

`snake_case` is legal but **not** Java convention; it usually mirrors a database column or a JSON field.

**Hard rules:** only letters, digits, `_` and `$`; no leading digit; not a keyword (`if`, `class`, `new`, `int`...) or `true`, `false`, `null`; case-sensitive (`total` differs from `Total`).

::::deep[Naming rule details]
- Guess first: `abc`, `1abc`, `ab_c`, `_abc`, `$abc`, `ab-c`, `_123`, `$123`, `if`, `$if`. Only `1abc` (starts with a digit), `ab-c` (`-` is the minus operator) and `if` (a keyword) are invalid.
- `điểm` is legal too (Unicode letters), but don't use it.
- Since Java 9, `_` on its own is a keyword too.
- `$if` is fine because it's no longer a keyword. Legal doesn't mean advisable: `$` is meant for generated code, and `_123` tells the reader nothing.
::::

### Casting

**Key idea:** narrow to wide is automatic (widening); wide to narrow needs `(type)` (narrowing) and loses data without warning.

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

### Characters are numbers: ASCII, Unicode and number bases

**Key idea:** a `char` is an unsigned 16-bit integer, so you can do arithmetic with it.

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

::::deep[Unicode, UTF-16, UTF-8 and literals in four bases]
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
::::

## Exercises

All solutions were run on JDK 21.

### Group 2: variables and data types

- **2.1.** Solve `ax + b = 0`; don't forget `a = 0`.
- **2.2.** Convert inches to centimeters (1 inch = 2.54 cm).
- **2.3.** Convert Celsius ↔ Fahrenheit: `C 40` gives `104`, `F 10` gives `-12.2`.
- **2.4.** Convert minutes into years, days, hours, minutes (a year is 365 days): 71 minutes is `0 years, 0 days, 1 hours, 11 minutes`.
- **2.5.** Compute the factorial n!.

::::deep[Solutions 2.1–2.5]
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

- **2.7.** Convert a positive integer below 1000 to Roman numerals.
- **2.8.** Can three numbers be a triangle's sides? If so, its kind, perimeter and area.
- **2.9.** Check for a perfect number (equal to the sum of its proper divisors, e.g. 6 = 1 + 2 + 3).
- **2.10.** Solve the quadratic `ax² + bx + c = 0`.
- **2.11.** Withdraw an amount using as few banknotes as possible, with denominations 500, 200, 100, 20, 10, 5, 2 and 1.

::::deep[Solutions 2.7–2.11]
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
::::

:::tradeoff[Greedy vs dynamic programming for making change]{level=mid}
Greedy (largest note first) is optimal for 500, 200, 100, 20, 10, 5, 2, 1 because this is a "canonical" coin system. For {1, 3, 4} and an amount of 6, greedy picks 4+1+1 (3 coins), the optimum is 3+3 (2 coins): you need dynamic programming.
:::

- **2.12. Build an order**: read the name, price and quantity of 3 products, then print the average price and the total. Money uses `BigDecimal`; read every value with `nextLine()` and parse it by hand to sidestep the `nextInt`/`nextLine` trap.

::::deep[Solution 2.12]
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

### Lab 01: reading from the keyboard and printing results

The task:

1. Read a student's name and average score and print it as `"Eric" scored 9.6`.
2. Read the two sides of a rectangle and print its perimeter, area and shorter side.
3. Read the edge of a cube and print its volume.

::::deep[Solution to Lab 01 and notes]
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

- [ ] 8 primitive types; `String` is an immutable class.
- [ ] The stack holds the `int` and the reference; the `String` object sits on the heap.
- [ ] `int q = map.get("x")` throws `NullPointerException` when the key is missing.
- [ ] `(byte) 200`, `(int) 3.99`, `long → float` lose data; guard with `Math.toIntExact`.
- [ ] Money: `BigDecimal` or a `long` in the smallest unit, never `double`.
- [ ] `010` is 8; identifiers with a leading zero go in a `String`.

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
