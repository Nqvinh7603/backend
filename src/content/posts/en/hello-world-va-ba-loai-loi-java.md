---
title: "Java basics: Hello World, compiling, the three kinds of errors and the first exercises"
description: "Why an error found later costs more: compile errors, runtime errors and silent logic errors such as integer division and overflow; javac, java and Java 25 compact source files; how to read error messages and review AI-written fixes."
date: 2026-11-17
area: java-core
level: junior
kind: concept
series: backend-fundamentals
tags: [hello-world, javac, integer-division, compile-error, integer-overflow]
---

> **Java basics** series: [1. JVM and JDK](/en/posts/java-co-ban) · **2. Hello World and the three kinds of errors** · [3. Variables and types](/en/posts/bien-va-kieu-du-lieu-java) · [4. Operators and branching](/en/posts/toan-tu-va-re-nhanh-java) · [5. Loops and methods](/en/posts/java-co-ban-phan-2) · [6. Arrays and strings](/en/posts/mang-va-chuoi-java)

:::summary
```mermaid
flowchart LR
  SRC["Greeting.java"] -->|javac| BC["Greeting.class"]
  BC -->|"java Greeting"| JVM["JVM runs main"]
  SRC -.->|"cheapest"| E1["Compile error"]
  JVM -.->|"with a stack trace"| E2["Runtime error"]
  JVM -.->|"silent, most expensive"| E3["Logic error"]
```

- `javac` turns `.java` into `.class` bytecode; `java` takes a **class name** (`java Greeting`), or runs a source file directly with `java Greeting.java`.
- Three kinds of errors: compile (`javac` stops you), runtime (an exception with a stack trace), logic (nothing reported, just wrong output).
- The later an error shows up, the more it costs; your job is to turn logic errors into compile or runtime errors.
- Classic logic traps: `7 / 2 == 3`, `1/3 == 0`, `1_000_000 * 1_000_001` goes negative, comparing `double`s with `==`.
- Error messages always name the file, the line and the cause; read the first line and your first frame before asking an AI.

**Read on if:** you are new to Java, or you tend to paste whole error messages into an AI without reading them.
:::

::::sheet
### The smallest Java program
A **class** with a **`main`** method. A file holds at most one `public` class, and the file name matches it. Classic `main` is `static` because the JVM calls it before any object exists; since Java 25 a small program can use `void main()`.

```java
public class Greeting { // Greeting.java
  public static void main(String[] args) {
    System.out.print("2 + 3 = "); // no newline
    System.out.println(2 + 3); // then newline
  }
}
```

### Compiling and running
**`javac`** turns `.java` into **bytecode** `.class` (intermediate code the JVM understands). **`java`** starts the JVM and takes a **class name**, not a `.class` file.

- `javac Greeting.java`: produces `Greeting.class`
- `java Greeting`: runs by class name
- `java Greeting.java`: Java 11+, compiles in memory, runs
- In a package: `java com.vinhnq.demo.Greeting`

### Three kinds of errors
The later an error is found, the more it costs. A **logic error** never reports itself; only tests catch it.

| Kind | Found when | Example |
| --- | --- | --- |
| Compile | `javac` runs | Missing `;`, typo in a name |
| Runtime | The program runs | `1 / 0`, a call on `null` |
| Logic | Never | Integer division in an average |

### Integer division and int overflow
Two `int`s divide as **integer division**, dropping the fraction. An `int * int` past 32 bits **wraps to negative** without a word.

```java
int a = 7 / 2;        // 3
double b = 7.0 / 2;   // 3.5
double c = 1 / 3;     // 0.0: int division first
int n = 1_000_000 * 1_000_001; // negative
long m = 1_000_000L * 1_000_001; // correct
Math.multiplyExact(x, y); // throws on overflow
```

### Floating point has its own rules
Integers and floating-point numbers treat division by zero differently. A **`double`** can't represent most decimals exactly, so don't compare with `==`.

- `1 / 0` throws `ArithmeticException`
- `1.0 / 0` gives `Infinity`, no exception
- Compare with a tolerance: `Math.abs(a - b) < 1e-9`

### Remember
- The file name matches the `public` class.
- `java` takes a class name, not a `.class` file.
- Logic errors are the most dangerous: they're silent.
- Division gives a decimal only if one side is floating point.
### Interview points
- Why is `main` `public static`? → The JVM calls it from outside, before any object.
- What is `7 / 2`? → 3, integer division; `7.0 / 2` gives 3.5.
- Why is the product negative? → 32-bit `int` overflow; use `long`.
### Common mistakes
- Typing `java Greeting.class` and getting "could not find or load main class".
- Writing `4 * (1 - 1/3 + 1/5)` and getting exactly 4.
- Comparing two `double`s with `==` and getting the wrong answer.
::::

## 1. The real problem

The learning-progress page showed `0%` for every student for a week, including those who had finished 37 of 40 lessons. Logs were clean, tests green. The culprit was one line, `done / total * 100`, on two `int`s.

## 2. Why late errors are expensive

**Key idea:** every error is stopped at one of three checkpoints; the farther the checkpoint is from your keyboard, the more the error costs and the harder it is to find.

```mermaid
flowchart LR
  K["Write code"] --> C{"Compiler"}
  C -->|"stopped: fixed in 10 seconds"| K
  C --> R{"At run time"}
  R -->|"exception, stack trace: minutes"| K
  R --> U["Users see wrong numbers"]
  U -->|"nobody reports it: days"| K
```

| Kind | Who finds it | Points at the bug | In other languages |
| --- | --- | --- | --- |
| Compile | compiler, IDE | yes: file, line, column | Go, Rust, TypeScript also stop you before running; plain Python and JavaScript have no such checkpoint |
| Runtime | the running program | yes: stack trace | Go `panic`, Python `ZeroDivisionError`, Node `TypeError` |
| Logic | tests, or users | no | integer division exists in Go and C#; in JavaScript `7 / 2` is `3.5`, but numbers above 2^53 lose precision |

A logic error is not Java's fault: the code does **exactly what you wrote**, not **what you meant**.

## 3. Mental model

**Key idea:** push errors to the left of the diagram. Whatever can go wrong silently, turn into a compile error or an exception.

| Technique | Use when | Don't use when |
| --- | --- | --- |
| `long` instead of `int` | money totals, accumulated counts, ids | huge arrays where memory is measured to be tight |
| `Math.multiplyExact`, `addExact` | the value can overflow and overflow is a bug (money, stock) | hash functions that wrap on purpose |
| One floating-point operand (`done * 100.0 / total`) | ratios, averages for display | money: use a `long` of the smallest unit or `BigDecimal` |
| Compare `double`s within a tolerance | measurements, coordinates | money, comparison keys |
| `java Greeting.java`, compact source files | quick experiments, scripts, learning | production services: build a JAR with Maven or Gradle |

## 4. In Java

**Key idea:** compile, run, then read the error in a fixed order: the first line, then the first frame in your own code.

```java
// Progress.java: javac Progress.java && java Progress
public class Progress {
    static double percent(int done, int total) {
        return done * 100.0 / total;          // 37, 40 -> 92.5; done / total * 100 gives 0
    }
    public static void main(String[] args) {
        System.out.println(percent(37, 40));
        System.out.println(1_000_000L * 1_000_001);        // 1000001000000
        System.out.println(Math.multiplyExact(1_000_000, 1_000_001)); // throws instead of going negative
    }
}
```

```text
92.5
1000001000000
Exception in thread "main" java.lang.ArithmeticException: integer overflow
	at java.base/java.lang.Math.multiplyExact(Math.java:992)
	at Progress.main(Progress.java:9)
```

Reading a stack trace: the first line is the **error type and reason**; the `at` lines go from where it was thrown up to `main`. Skip JDK frames (`java.base/...`) and stop at the first frame that names your class. Other languages: Go prints `panic: runtime error: integer divide by zero` with a goroutine trace; Node prints `TypeError` with `at file:line:col`; Python prints its traceback the other way round, with the failing line **last**.

::::deep[Hello World, the minimum syntax and the command line]
The smallest Java program is one class with a `main` method. You compile it to bytecode with `javac` and run it with `java`.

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

| Part | Meaning |
| --- | --- |
| `public class Greeting` | At most one `public` top-level class per file, and the file name must match it (`Greeting.java`) |
| `public static void main(String[] args)` | The entry point; `static` because the JVM calls it before any object exists |
| `print` / `println` | Prints without / with a line break; strings go in `"..."`, statements end with `;` |
| Comments | `//` for one line, `/* ... */` for several, `/** ... */` for Javadoc |
| `+ - * / %` | **The first trap:** dividing two integers drops the fraction, `7 / 2 == 3`; with a floating-point operand, `7.0 / 2 == 3.5` |

Compile from the command line once to see what the IDE does for you. **Bytecode** is intermediate code the JVM understands, not the CPU's machine code.

```bash
mkdir -p ~/code/java-core && cd ~/code/java-core   # keep paths free of spaces and accents to avoid trouble
javac Greeting.java        # produces Greeting.class (bytecode)
java Greeting              # run it: pass the CLASS NAME, without .class
java Greeting.java         # Java 11+: compile in memory and run, no .class file written
javap -c Greeting          # show the bytecode javac produced
```

Running a source file directly arrived in Java 11 (JEP 330); since Java 22 (JEP 458) a program launched this way can also use other `.java` files in the same directory.

:::pitfall[`java Greeting.class` can't find the class]{level=junior}
`java` takes a **class name** (or, since Java 11, a `.java` file), not a `.class` file. `java Greeting.class` fails with `Could not find or load main class Greeting.class`, because the JVM looks for a class called `class` in a package called `Greeting`.

If the class lives in package `com.vinhnq.demo`, run it from the directory that contains `com/` as `java com.vinhnq.demo.Greeting`, or point at the classpath with `java -cp out com.vinhnq.demo.Greeting`.
:::

:::til[Java 25 compact source files]{level=junior}
Since Java 25 (JEP 512, previewed from Java 21), a small program can be written as `void main() { IO.println("Hi"); }` (compact source files): no class declaration, and `main` needs neither `public`, `static` nor a parameter. The launcher prefers a `main` with `String[]`; if `main` is not `static`, it first creates an object through the no-arg constructor. `IO` lives in `java.lang`, so no import is needed. On JDK 21 the same file fails with `unnamed classes are a preview feature and are disabled by default`. Production code still uses full classes with `public static void main(String[] args)`.
:::
::::

::::deep[The three kinds of errors and division by zero]
The later an error shows up, the more it costs; a logic error never reports itself, so only tests catch it.

| Kind | When it shows up | Example |
| --- | --- | --- |
| Syntax (compile) error | When `javac` compiles | A missing `;`, a misspelled variable name |
| Runtime error (exception) | While the program runs | `1 / 0` throws `ArithmeticException`, dereferencing `null` throws `NullPointerException` |
| Logic error | Never reported; the output is simply wrong | Using integer `/` to compute an average |

An **exception** is an error object the program "throws" at run time. Only unit tests, including edge cases, guard against logic errors.

:::pitfall[`1 / 0` throws but `1.0 / 0` returns `Infinity`]{level=junior}
Integer `1 / 0` throws, but `1.0 / 0` gives `Infinity` and `0.0 / 0` gives `NaN`. Floating-point arithmetic follows IEEE 754 (the common standard for floating-point numbers) and never throws.
:::

:::pitfall[`1/3` is 0 in Java, so `4 * (1 - 1/3 + 1/5 - …)` prints 4]{level=junior}
Type the Leibniz series with integer literals, `4 * (1 - 1/3 + 1/5 - 1/7 + 1/9 - 1/11 + 1/13)`, and it prints `4`. Dividing two `int`s is integer division, so `1/3`, `1/5` and the rest are all 0, and the compiler doesn't warn you. Make one side floating-point (`1.0 / 3` or `1 / 3.0`) to get real division.

The same bug appears in percentages: `done / total * 100` with two `int`s is almost always 0; write `done * 100.0 / total`.
:::
::::

::::deep[Basic drills 1.1–1.3: print statements, large JAVA letters, text blocks and printf]
These drills **forbid variables and loops**; you only print the results of expressions. All solutions were run on JDK 21.

**1.1. Print three welcome lines** (about Java, computer science and programming): three `System.out.println` calls.

**1.2. Print the word JAVA in large letters over 4 lines**, with each letter drawn using that letter itself (J, A, V, A side by side). Print statements only.

**1.3. Print a table of `a`, `a^2` and `a^3` for a = 1, 2, 3, 4.**

```java
System.out.println("   J    A     V     V    A");
System.out.println("   J   A A     V   V    A A");
System.out.println("J  J  AAAAA     V V    AAAAA");
System.out.println(" J J A     A     V    A     A");
```

Output:

```text
   J    A     V     V    A
   J   A A     V   V    A A
J  J  AAAAA     V V    AAAAA
 J J A     A     V    A     A
```

The logic of 1.2 is trivial; the hard part is lining up the columns. Sketch the shape on squared paper (or in an editor with a monospaced font), count the spaces before each character, and only then type the code. Each "A" grows one column wider per row and the "V" shrinks, so you only need to check where the two edges land.

A senior would reach for a **text block** (Java 15+, a multi-line string in `"""`): the drawing in the source looks exactly like the output, with no escaping. Java strips the common indentation, measured from the least-indented line (including the line with the closing `"""`):

```java
System.out.print("""
       J    A     V     V    A
       J   A A     V   V    A A
    J  J  AAAAA     V V    AAAAA
     J J A     A     V    A     A
    """);
```

Exercise 1.3:

```java
System.out.printf("%-6s%-6s%-6s%n", "a", "a^2", "a^3");
System.out.printf("%-6d%-6d%-6d%n", 1, 1 * 1, 1 * 1 * 1);
System.out.printf("%-6d%-6d%-6d%n", 2, 2 * 2, 2 * 2 * 2);
System.out.printf("%-6d%-6d%-6d%n", 3, 3 * 3, 3 * 3 * 3);
System.out.printf("%-6d%-6d%-6d%n", 4, 4 * 4, 4 * 4 * 4);
```

```text
a     a^2   a^3
1     1     1
2     4     8
3     9     27
4     16    64
```

`%-6d` means left-aligned in a 6-character column; let `printf` line up the columns instead of counting spaces by hand. Variables and loops are banned here, hence the four repeated lines; in real code you'd write `for (int a = 1; a <= 4; a++)` around a single `printf`. Don't use `Math.pow(a, 2)` for integers: it returns a `double` (printing `4.0`) and is slower than a multiplication.
::::

::::deep[Basic drills 1.4–1.6: Math.PI, the Leibniz series and Gauss's formula]
**1.4–1.5. Perimeter and area of a circle (r = 5.5 cm) and a rectangle (4.5 × 7.9 cm).**

**1.6. Print the results of four expressions:** (a) `(9.5 × 4.5 − 2.5 × 3) / (45.5 − 3.5)`, (b) `1 + 2 + … + 9`, (c) `1 + 2 + … + 1,000,000`, (d) `4 × (1 − 1/3 + 1/5 − 1/7 + 1/9 − 1/11 + 1/13)`.

These two exercises hit all three number traps: `4.5 * 7.9` prints `35.550000000000004`, (d) typed with integers prints `4`, and (c) computed in `int` goes negative.

```java
System.out.println("Circle perimeter: " + 2 * Math.PI * 5.5);    // 34.557...
System.out.println("Circle area: " + Math.PI * 5.5 * 5.5);       // 95.033...
System.out.println("Rectangle perimeter: " + 2 * (4.5 + 7.9));   // 24.8
System.out.printf("Rectangle area: %.2f%n", 4.5 * 7.9);          // 35.55
```

Use `Math.PI` rather than `3.14`. Printing `4.5 * 7.9` directly gives `35.550000000000004`, because binary floating point can't represent 0.1 exactly. Format the output with `%.2f`.

```java
System.out.println((9.5 * 4.5 - 2.5 * 3) / (45.5 - 3.5));   // (a) 0.8392857142857143
System.out.println(1 + 2 + 3 + 4 + 5 + 6 + 7 + 8 + 9);       // (b) 45
System.out.println(4 * (1.0 - 1.0 / 3 + 1.0 / 5 - 1.0 / 7
        + 1.0 / 9 - 1.0 / 11 + 1.0 / 13));                   // (d) 3.2837384837384844
```

(a) and (b) are just about precedence: multiplication binds tighter than subtraction, and the denominator needs its own parentheses. Expression (d) is the first seven terms of the **Leibniz series**, `π/4 = 1 − 1/3 + 1/5 − 1/7 + …`.

The result, 3.28, is still far from 3.14159 because the series converges very slowly: adding the `−1/15` term gives 3.017, and you need millions of terms for six correct digits. The exercise shows how a computer can approximate π by summing terms; real code just uses `Math.PI`.

For (c), loops are banned, so use Gauss's formula `n(n+1)/2`:

```java
System.out.println(1_000_000L * (1_000_000L + 1) / 2); // 500000500000
System.out.println(1_000_000 * (1_000_000 + 1) / 2);   // -363189984: int overflow!
```

This is a lesson in **overflow** (a result too big for its type): multiplying two `int`s gives an `int`, and the result wraps around silently. Make one operand a `long` and the whole calculation is done in `long`.
::::

::::deep[Basic drills 1.7–1.10: unit conversions, a population forecast, Cramer's rule]
**1.7. A runner covers 14 km in 45 minutes 30 seconds. Print the average speed in miles per hour (1 mile = 1.6 km).**

**1.8. A runner covers 24 miles in 1 hour 40 minutes 35 seconds. Print the average speed in km/h.**

**1.9. Population forecast for the next five years.** Assume one birth every 7 seconds, one death every 13 seconds, one new immigrant every 45 seconds, a current population of 312,032,486, and 365 days per year.

```java
System.out.println((14 / 1.6) / ((45 * 60 + 30) / 3600.0)); // 1.7: ≈ 11.54 mph
System.out.println((24 * 1.6) / ((1 * 3600 + 40 * 60 + 35) / 3600.0)); // 1.8: ≈ 22.91 km/h
```

Note the `3600.0`: with `3600`, dividing seconds by it would be integer division and give 0 or 1.

```java
// seconds per year = 365 * 24 * 60 * 60 = 31_536_000
System.out.println(312_032_486L + 31_536_000L * 1 / 7 - 31_536_000L * 1 / 13 + 31_536_000L * 1 / 45);
System.out.println(312_032_486L + 31_536_000L * 2 / 7 - 31_536_000L * 2 / 13 + 31_536_000L * 2 / 45);
// ... and the same for years 3, 4, 5. Year 1 gives 314812582, year 5 gives 325932970
```

Compute each year from the *total number of seconds*. Taking one year's growth and multiplying it by five lets the integer-division error accumulate.

**1.10. Solve a 2×2 linear system with Cramer's rule.** For `ax + by = e`, `cx + dy = f` with `ad − bc ≠ 0`: `x = (ed − bf)/(ad − bc)` and `y = (af − ec)/(ad − bc)`. The system to solve:

```text
3.4x + 50.2y = 44.5
2.1x + 0.55y = 5.9
```

So a = 3.4, b = 50.2, c = 2.1, d = 0.55, e = 44.5 and f = 5.9. The determinant `ad − bc = 1.87 − 105.42 = −103.55` is non-zero, so there is exactly one solution. Plug the numbers in:

```java
System.out.println("x = " + (44.5 * 0.55 - 50.2 * 5.9) / (3.4 * 0.55 - 50.2 * 2.1)); // 2.623901496861419
System.out.println("y = " + (3.4 * 5.9 - 44.5 * 2.1) / (3.4 * 0.55 - 50.2 * 2.1));   // 0.7087397392563978
```

Check by substituting back: `3.4 · 2.6239 + 50.2 · 0.7087 ≈ 44.5` and `2.1 · 2.6239 + 0.55 · 0.7087 ≈ 5.9`. The exercise prints the coefficient as `.55`; Java accepts the literal `.55` too, but `0.55` is easier to read.

To make sure the formula is typed correctly, try it first on a system with integer roots, such as `2x + 3y = 8`, `5x − y = 3` (x = 1, y = 2):

```java
System.out.println("x = " + (8.0 * -1 - 3 * 3) / (2 * -1 - 3 * 5));  // 1.0
System.out.println("y = " + (2.0 * 3 - 5 * 8) / (2 * -1 - 3 * 5));   // 2.0
```

What a senior would add:

- Print with `printf("%.4f")` instead of sixteen decimals.
- Test the determinant against a tolerance (`Math.abs(det) < 1e-9`) rather than `== 0`, because with `double` a determinant that is mathematically zero often comes out as something like `1e-17`.
- For larger systems use Gaussian elimination or a library (Apache Commons Math), since Cramer's rule needs n + 1 determinants, which gets expensive fast.
::::

## 5. Working with AI

**Key idea:** AI is very good at fixing compile errors, but tends to "fix" runtime errors by hiding them and does not notice logic errors on its own; that part is yours.

**Give to the AI:** explaining an unfamiliar error message, generating edge cases for tests (0, negatives, `Integer.MAX_VALUE`, empty lists), rewriting a pile of `println` calls into `printf` or a text block.

**Check yourself in AI-written code:**

- [ ] Every `/` between two integers is intentional; ratios and averages have a floating-point operand.
- [ ] Multiplying or summing money or quantities uses `long` or `Math.*Exact`.
- [ ] No two `double`s compared with `==`; no money in a `double`.
- [ ] No new `try/catch` that only silences an exception (`return 0`, `return null`).
- [ ] Tests cover the edges: zero denominator, empty list, very large values.
- [ ] The code actually runs with `javac` + `java` (or `mvn test`), not just "looks right".

**Sample prompt:**

```text
Here is an error message and the Java file it refers to.
1. Explain the first line of the error in one sentence and point to the failing line.
2. Is this a compile, runtime or logic error? Why.
3. Propose a root-cause fix; do not wrap it in try/catch to hide the error.
4. Write a JUnit test that fails on the current code and passes with the fix.
```

## 6. Exercises for the AI era

**Key idea:** practise reading errors and reviewing an AI's fixes, not typing print statements.

### Exercise 1: Read a compile error

You renamed the file to be "properly lowercase" and the AI agreed. `javac greeting.java` says:

```text
greeting.java:1: error: class Greeting is public, should be declared in a file named Greeting.java
public class Greeting {
       ^
1 error
```

Give the cause, two fixes, and why an AI might have missed this rule.

::::deep[Solution to exercise 1]
The rule: a `public` class must live in a file with the same name, case included. Fix it by renaming the file back to `Greeting.java` (the Java convention), or by dropping `public` from the class if this is just a scratch file. On macOS and Windows the file system is usually case-insensitive, so the rename may "seem to work" locally and then break on Linux CI. An AI sees the file contents, not the file name, so it easily misses this. Read the `error:` line first; the rest is just the location.
::::

### Exercise 2: Review an AI fix for a runtime error

Last night's report stopped with:

```text
Exception in thread "main" java.lang.ArithmeticException: / by zero
	at Progress.average(Progress.java:11)
	at Progress.main(Progress.java:18)
```

The AI proposes wrapping `average` in `try { ... } catch (ArithmeticException e) { return 0; }` and describes it as "fully handled". Do you approve?

::::deep[Solution to exercise 2]
No. The first frame in your code is `Progress.average` line 11: `sum / scores.length` on an empty array. The AI's fix turns a runtime error (with a stack trace) into a logic error (silent): a student with no scores shows an average of 0, which looks like a bad grade. Root-cause fix: make a business decision for the empty case (return `OptionalDouble`, or show "no scores yet"), add a test with an empty array, and if you need a fraction use `(double) sum / scores.length`. The message above was reproduced on JDK 21.
::::

### Exercise 3: Pick one of three AI fixes

`percent(int done, int total)` returns `0.0` for `37, 40`. The AI offers three versions; pick one and reject the others with reasons:

```java
return (double) (done / total) * 100;   // A
return done * 100.0 / total;            // B
return done / total * 100.0;            // C
```

::::deep[Solution to exercise 3]
Pick **B**: `done * 100.0` is floating-point from the start, and `37, 40` gives `92.5` (run on JDK 21). **A** casts *after* the integer division: `(double) 0 * 100` is still `0.0`, a subtle bug because the word `double` makes it look fixed. **C** also divides integers first (`37 / 40 == 0`). The proving test: `assertEquals(92.5, percent(37, 40), 1e-9)` fails for A and C. With `total == 0`, B returns `NaN` or `Infinity` instead of throwing; guard against it first.
::::

## Remember

- [ ] Compile with `javac`, run with `java <class name>` or `java File.java`; know that `void main()` is only the short form for small programs since Java 25.
- [ ] Tell the three kinds of errors apart; logic errors are the most dangerous because nothing reports them.
- [ ] Read a stack trace: the first line, then the first frame in your own code.
- [ ] `7 / 2 == 3`; `1_000_000 * 1_000_001` overflows: use `long` or `Math.multiplyExact`; `1.0 / 0` gives `Infinity`.
- [ ] Never compare two `double` values with `==`; use a tolerance.
- [ ] Reject AI fixes that hide an exception behind a `catch` returning a default value.

## References

- [JEP 330: Launch Single-File Source-Code Programs](https://openjdk.org/jeps/330) (Java 11)
- [JEP 458: Launch Multi-File Source-Code Programs](https://openjdk.org/jeps/458) (Java 22)
- [JEP 512: Compact Source Files and Instance Main Methods](https://openjdk.org/jeps/512) (Java 25)

## Useful phrases for interviews

- "**javac** compiles source into bytecode; the JVM never sees the `.java` file."
- "A **logic error** is the worst kind because nothing fails; that's what our edge-case tests are for."
- "Both operands are `int`, so this is **integer division** and the fraction is **truncated**."
- "The product **overflowed** `int` and **wrapped around**; promoting one operand to `long` fixes it."
- "`main` is the **entry point**; the JVM calls it before any object exists."
- "I never compare doubles with `==`; I compare them **within a tolerance**."
- "A **compile error** stops the build, a **runtime exception** stops the request, and a logic error stops nothing, which is the scary part."
- "For a quick experiment I run the **source file directly**; for anything real I build a JAR."
