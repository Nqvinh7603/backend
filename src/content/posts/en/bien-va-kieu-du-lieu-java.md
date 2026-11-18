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

> **Java basics** series: [1. JVM and JDK](/en/posts/java-co-ban) · [2. Hello World and the three kinds of errors](/en/posts/hello-world-va-ba-loai-loi-java) · **3. Variables and types** · [4. Operators and branching](/en/posts/toan-tu-va-re-nhanh-java) · [5. Loops and methods](/en/posts/java-co-ban-phan-2) · [6. Arrays and strings](/en/posts/mang-va-chuoi-java) · [7. Console and text files](/en/posts/doc-ghi-file-java) · [8. Byte streams and serialization](/en/posts/byte-stream-va-serialization)

Picking the wrong data type is the source of some of the hardest bugs to spot: overflow that raises no error, money computed in `double` that drifts by a cent, casts that silently drop data.

This post covers variables, the 8 primitive types, primitives vs references in memory, wrapper classes, naming rules and casting. Binary and two's complement live in [operators and branching](/en/posts/toan-tu-va-re-nhanh-java), next to the bitwise operators. Read [the JVM post](/en/posts/java-co-ban) and [Hello World](/en/posts/hello-world-va-ba-loai-loi-java) first. Next up: [operators and branching](/en/posts/toan-tu-va-re-nhanh-java).

## 1. Variables and data types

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
- The slides say `float`/`double` are precise to "6–7 / 15 decimal places". They mean **significant digits**, counted from the first non-zero digit wherever the decimal point is: `0.123456789f` becomes `0.12345679`, and `1234.56789f` becomes `1234.5679`.
- A `char` is not always one user-visible character. The emoji 😀 takes two `char`s (a surrogate pair), so `"😀".length() == 2`.
:::

`String` is **not** a primitive. It is an immutable class; more on that in [wrapper classes, BigDecimal and String](/en/posts/wrapper-bigdecimal-va-string).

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

A local primitive variable holds the value itself. A reference variable holds only the *address* of an object on the heap. Keep this picture in mind and it becomes obvious why passing an array to a method lets the method change it while passing an `int` doesn't (see [the loops and methods post](/en/posts/java-co-ban-phan-2)).

### Why Java separates primitives from references

Reference types include `String`, `Object`, arrays (`int[]` is an object too), collections (`List`, `Map`, `Set`) and every class you write. Java keeps 8 primitive types apart for **performance**: an `int` is 4 bytes stored right in the variable or field, while an object needs a header (roughly 12–16 bytes), a reference pointing to it, and an extra memory load to reach the value. In exchange, primitives have no methods, can't be `null` and can't be used directly with generics.

### Wrapper classes, boxing and unboxing

Each primitive has a matching "wrapper" class: `byte → Byte`, `short → Short`, `int → Integer`, `long → Long`, `float → Float`, `double → Double`, `char → Character`, `boolean → Boolean`. You need wrappers because collections only hold objects (`List<Integer>`, there is no `List<int>`), because you sometimes need `null` to mean "no value" (a nullable database column), and because wrappers carry handy utility methods.

```java
Integer boxed = 42;                    // autoboxing: the compiler writes Integer.valueOf(42)
int unboxed = boxed;                   // unboxing: the compiler writes boxed.intValue()
int parsed = Integer.parseInt("123");  // String -> int; a malformed string throws NumberFormatException
Integer.MAX_VALUE;                     // 2147483647
Character.isDigit('7');                // true
Boolean.parseBoolean("yes");           // false: only "true" (case-insensitive) is true
```

:::pitfall[Unboxing a `null` wrapper throws `NullPointerException`]{level=junior}
`Map<String, Integer> stock = new HashMap<>(); int q = stock.get("x");` throws `NullPointerException`, because `get` returns `null` and the compiler inserted `.intValue()`. Since Java 14 the message says exactly that: `Cannot invoke "java.lang.Integer.intValue()" because the return value of "java.util.Map.get(Object)" is null`. Use `getOrDefault("x", 0)`, or keep the `Integer` and check for `null`. The `Integer` cache and the other wrapper traps are covered in [wrapper classes, BigDecimal and String](/en/posts/wrapper-bigdecimal-va-string).
:::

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
**Hard rules** (break them and the code won't compile, unlike the conventions above):

- Only letters, digits, `_` and `$`. `điểm` is legal too (Unicode letters), but don't use it.
- Must not start with a digit.
- Must not be a keyword (`if`, `class`, `new`, `int`...) or the literals `true`, `false`, `null`. Since Java 9, `_` on its own is a keyword too.
- Case-sensitive: `total` and `Total` are different variables.

Guess before reading the answer: `abc`, `1abc`, `ab_c`, `_abc`, `$abc`, `ab-c`, `_123`, `$123`, `if`, `$if`. Only `1abc` (starts with a digit), `ab-c` (`-` is the minus operator) and `if` (a keyword) are invalid. `$if` is fine because it's no longer a keyword. Legal doesn't mean advisable: `$` is meant for generated code, and `_123` tells the reader nothing.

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

### Characters are numbers: ASCII, Unicode and number bases

Computers only store numbers, so every character is given a numeric code. **ASCII** is a 7-bit code (values 0 to 127) dating from the 1960s, covering English letters, digits, punctuation and a few control characters. A few landmarks worth memorizing:

| Character | Decimal | Hex | Note |
| --- | --- | --- | --- |
| `'\n'` | 10 | `0x0A` | line feed (LF) |
| `' '` | 32 | `0x20` | space |
| `'0'` … `'9'` | 48 … 57 | `0x30` … `0x39` | the character `'0'` is not the number 0 |
| `'A'` … `'Z'` | 65 … 90 | `0x41` … `0x5A` | |
| `'a'` … `'z'` | 97 … 122 | `0x61` … `0x7A` | lowercase = uppercase + 32 |

In Java, `char` is an unsigned 16-bit integer, so you can do arithmetic with it:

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

ASCII is just the first 128 codes of **Unicode**. Unicode assigns a number (a *code point*, written like `U+0110` for Đ) to more than 150,000 characters across every writing system. Java stores strings as **UTF-16**: a `char` is one *UTF-16 code unit*, enough for characters from `U+0000` to `U+FFFF`; anything beyond that, such as an emoji, takes two `char`s. So the slides' "cast a `char` to `int` to get its ASCII code" is only true for the first 128 characters: `(int) 'Đ'` is 272, which isn't in any ASCII table. When a string is written to a file or sent over the network it is encoded into bytes, usually as UTF-8. In UTF-8 an ASCII character still takes exactly one byte, which is a big part of why UTF-8 became the universal default.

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

Hex is the one you'll meet most at work, because each hex digit maps to exactly 4 bits: colours like `0xFF8800`, error codes, memory addresses in logs, hash values, and `A` escapes in strings.

:::pitfall[An integer literal with a leading zero is octal]{level=junior}
`int code = 010;` prints `8`, not `10`, because a literal starting with `0` is read as base 8. And `int month = 09;` doesn't compile at all, since 8 and 9 aren't octal digits. This bites people who type months (`08`), postal codes or branch codes as numbers. Values like these are identifiers, so store them as `String`: the leading zero matters and you never do arithmetic on them.
:::

## Exercises

Each prompt is a short paraphrase. All solutions were run on JDK 21.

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

Money uses `BigDecimal`, and every value is read with `nextLine()` and parsed by hand, which sidesteps the `nextInt`/`nextLine` trap explained in [the console and file I/O post](/en/posts/doc-ghi-file-java).

### Lab 01: reading from the keyboard and printing results

The task, paraphrased: (1) read a student's name and average score and print it as `"Eric" scored 9.6`; (2) read the two sides of a rectangle and print its perimeter, area and shorter side; (3) read the edge of a cube and print its volume.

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
- What a senior would add: keep the calculations pure (no I/O) so they can be unit-tested; use `BigDecimal` if scores must be rounded by a formal rule; and always range-check user input rather than trusting it.

## Interview questions

### Junior

:::interview[What are Java's 8 primitive types? Is String one of them?]{level=junior}
`byte, short, int, long, float, double, char, boolean`. `String` is an immutable class (a reference type); the compiler just gives it special support for `"..."` literals and the `+` operator.
:::

:::interview[Which of these are valid identifiers: `1abc`, `_123`, `$if`, `ab-c`, `if`?]{level=junior}
Valid: `_123` and `$if`. Invalid: `1abc` (starts with a digit), `ab-c` (`-` is an operator), `if` (a keyword). The rules: only letters, digits, `_` and `$`, no leading digit, not a keyword or `true/false/null`, and a lone `_` has been a keyword since Java 9. Legal isn't the same as conventional: variables use `camelCase`, constants `UPPER_SNAKE_CASE`.
:::

:::interview[What are wrapper classes for? What is autoboxing?]{level=junior}
Wrappers (`Integer`, `Long`, `Double`...) turn a primitive into an object so it can go into collections and generics, represent `null`, and offer utilities such as `Integer.parseInt`. Autoboxing is the compiler converting `int` to `Integer` for you (via `Integer.valueOf`); unboxing is the reverse (via `intValue()`). The traps: unboxing `null` throws `NullPointerException`, and comparing two wrappers with `==` compares references.
:::

:::interview[Do local variables have default values?]{level=junior}
No. Only object fields and array elements get defaults (`0`, `false`, `null`...). Reading a local variable before assigning it is a compile error ("variable might not have been initialized"). That's how the compiler prevents C-style use of garbage values.
:::

:::interview[What is the type of `'a' + 1`? Why does `c = c + 1` fail for a `char c` while `c += 1` compiles?]{level=junior}
In arithmetic, a `char` (like a `byte` or `short`) is promoted to `int` first, so `'a' + 1` is the `int` 98. Assigning an `int` to a `char` is a narrowing conversion that needs an explicit cast, `c = (char) (c + 1)`, or the compiler rejects it. The compound assignment `c += 1` already includes that cast, so it compiles. For the same reason, `'A' + 'B'` prints 131 rather than `AB`.
:::

### Mid

:::interview[What is the difference between implicit and explicit casting? Give an example of data loss.]{level=mid}
Implicit (widening) casts go from a narrower to a wider type and happen automatically. Explicit (narrowing) casts go the other way and need `(type)`. Examples: `(byte) 200 == -56` (only the low 8 bits survive) and `(int) 3.99 == 3` (truncation). Even the implicit `long → float` conversion can lose precision.
:::

:::interview[Why is `0.1 + 0.2 != 0.3`? How do you handle money?]{level=mid}
`double` is IEEE 754 binary floating point, and 0.1 has no exact binary representation. For money, use `BigDecimal` (created from a `String`, with an explicit `RoundingMode`), or store a `long` in the smallest currency unit (cents, đồng).
:::

:::interview[Does `var` make Java dynamically typed?]{level=mid}
No. `var` is compile-time type inference for local variables: `var list = new ArrayList<String>()` has the fixed type `ArrayList<String>`, and assigning `list = 5` later is a compile error. `var` can't be used for fields, method parameters or return types, and it needs an initializer (no `var x;` or `var x = null;`).
:::

:::interview[Where do primitive variables and objects live in memory?]{level=mid}
Local variables, primitive or reference, live in the stack frame of the running method. Objects, arrays included, live on the heap; a reference variable only holds their address. A primitive that is a field of an object lives inside that object, so on the heap. One nuance: the JIT performs escape analysis, so an object that never escapes a method can be broken into scalar values and never allocated on the heap.
:::

### Senior

:::interview[Does integer overflow throw an exception? How do you guard against it in production code?]{level=senior}
No. Integers are stored in two's complement, so overflow silently wraps (`Integer.MAX_VALUE + 1 == Integer.MIN_VALUE`). Guards: `Math.addExact`, `multiplyExact` and `toIntExact` throw `ArithmeticException`; use `long` for money, counters and timestamps; use `BigInteger` when there's no known bound. A classic bug is the binary-search midpoint `(lo + hi) / 2`; write `lo + (hi - lo) / 2` or `(lo + hi) >>> 1` instead.
:::

:::interview[Why is there no `List<int>`, and how expensive is boxing with large data?]{level=senior}
Generics are erased to `Object`, and primitives aren't objects, so type arguments must be reference types. A `List<Integer>` with a million elements is an array of references (4–8 bytes each) plus a million `Integer` objects (around 16 bytes each) scattered across the heap, versus 4 contiguous MB for an `int[]`: 4–5 times the memory, many more cache misses, and extra GC pressure. For large numeric data, use primitive arrays, `IntStream`, or primitive-specialised collection libraries (fastutil, Eclipse Collections). Project Valhalla aims to allow generics over value types.
:::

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

---

Notes based on the Fundamentals of Backend course (Ronin Engineer) and the Hỏi Dân IT Java Core material, plus my own research, rewritten in my own words.
