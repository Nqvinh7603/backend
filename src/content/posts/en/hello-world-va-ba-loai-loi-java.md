---
title: "Java basics: Hello World, compiling, the three kinds of errors and the first exercises"
description: "Why an error found later costs more: compile errors, runtime errors and silent logic errors such as integer division and overflow; javac, java and Java 25 compact source files; how to read error messages and review AI-written fixes."
date: 2026-11-17
area: java-core
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [hello-world, javac, integer-division, compile-error, integer-overflow]
---

> **Java basics** series: [1. JVM and JDK](/en/posts/java-co-ban) · **2. Hello World and the three kinds of errors** · [3. Variables and types](/en/posts/bien-va-kieu-du-lieu-java) · [4. Operators and branching](/en/posts/toan-tu-va-re-nhanh-java) · [5. Loops and methods](/en/posts/java-co-ban-phan-2) · [6. Arrays and strings](/en/posts/mang-va-chuoi-java)

:::summary
```mermaid
flowchart LR
  SRC["Greeting.java"] -->|"javac"| BC["Greeting.class"]
  BC -->|"java Greeting"| JVM["JVM runs main"]
  SRC -.->|"cheapest"| E1["Compile error"]
  JVM -.->|"with a stack trace"| E2["Runtime error"]
  JVM -.->|"silent, most expensive"| E3["Logic error"]
```

- `javac` compiles `.java` into `.class` bytecode; `java` takes a **class name** (`java Greeting`), or runs a source file directly with `java Greeting.java`.
- Three kinds of errors: **compile** (`javac` stops you), **runtime** (an exception with a stack trace), **logic** (no report, just a wrong result).
- The later an error is found, the more it costs; your job is to turn logic errors into compile or runtime errors.
- Classic traps: `7 / 2 == 3`, `1_000_000 * 1_000_001` turning negative, comparing `double` with `==`.
- Read the first line and the first frame in your own code before asking an AI.

**Read on if:** you're new to Java, or you tend to paste whole error messages into an AI without reading them.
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
Two `int`s divide as **integer division**, dropping the fraction. An `int * int` past 32 bits **wraps around** (often to a negative number) without a word.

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

## 1. The problem

A learning progress page shows **0%** for every learner for a week, including those who finished 37 of 40 lessons. Logs are clean, tests are green. The culprit is one line, `done / total * 100`, with two `int`s.

## 2. Key idea

Every error is stopped at one of three checkpoints; the farther from the keyboard, the more it costs and the harder it is to find.

| Kind | Who finds it | Points to the bug | Time to fix |
| --- | --- | --- | --- |
| Compile | compiler, IDE | yes: file, line, column | seconds |
| Runtime | the running program | yes: stack trace | minutes |
| Logic | tests, or users | no | sometimes days |

A logic error isn't Java's fault: the code does **exactly what you wrote**, not **what you meant**. Plain Python and JavaScript have no compile checkpoint.

### 2.1 How do you push errors to the left?

| Approach | Use when | Don't use when |
| --- | --- | --- |
| `long` instead of `int` | money totals, accumulated counts, ids | huge arrays where memory is measured as tight |
| `Math.multiplyExact`, `addExact` | overflow is a bug (money, stock) | hashes that wrap on purpose |
| One floating-point operand (`done * 100.0 / total`) | ratios, displayed averages | money: use `long` or `BigDecimal` |
| Compare `double` with a tolerance | measurements, coordinates | money, comparison keys |
| `java Greeting.java` | quick tries, scripts, learning | production services: build a JAR with Maven or Gradle |

## 3. In Java

Compile, run, then read errors in a fixed order.

```java
// Progress.java: javac Progress.java && java Progress
public class Progress {
    static double percent(int done, int total) {
        return done * 100.0 / total;         // 37, 40 -> 92.5; done / total * 100 gives 0
    }
    public static void main(String[] args) {
        System.out.println(percent(37, 40));                       // 92.5
        System.out.println(1_000_000L * 1_000_001);                // 1000001000000
        System.out.println(Math.multiplyExact(1_000_000, 1_000_001));
        // Exception in thread "main" java.lang.ArithmeticException: integer overflow
        //     at java.base/java.lang.Math.multiplyExact(Math.java:...)
        //     at Progress.main(Progress.java:9)
    }
}
```

Reading a stack trace: the first line is **the error type and reason**; the `at` lines go from where it was thrown up to `main`. Skip JDK frames (`java.base/...`) and stop at the first frame with your class name. Python is the opposite: the failing line is **last** in the traceback.

::::deep[Hello World, division by zero and common compile errors]
- A `public` class must live in a file with the same name, case included: `public class Greeting` in `greeting.java` reports `class Greeting is public, should be declared in a file named Greeting.java`. macOS and Windows often ignore case, so the error may only show up on Linux CI.
- `1 / 0` throws `ArithmeticException: / by zero`; `1.0 / 0` gives `Infinity`, `0.0 / 0` gives `NaN`, with nothing thrown.
- `4.5 * 7.9` prints `35.550000000000004`: binary floating point can't represent every decimal exactly.
- `1 + 2 + ... + 1_000_000` in `int` prints `1784293664` instead of `500000500000`: the sum exceeds `Integer.MAX_VALUE` (2,147,483,647) and wraps around. A wrapped result isn't always negative.
- `java Greeting.java` compiles in memory and runs immediately, producing no `.class` file.
::::

## 4. Working with AI

AI is very good at fixing compile errors, but often "fixes" runtime errors by hiding them, and doesn't notice logic errors on its own.

**Hand to AI:** explaining unfamiliar error messages, generating edge cases for tests (0, negatives, `Integer.MAX_VALUE`, empty lists).

**Check in AI-written code:**

- [ ] Every `/` between two integers is intentional; ratios and averages have a floating-point operand.
- [ ] Multiplying or accumulating money or quantities uses `long` or `Math.*Exact`.
- [ ] No `double` compared with `==`; no money in `double`.
- [ ] No new `try/catch` that only swallows exceptions (`return 0`, `return null`).
- [ ] Tests cover a zero denominator, empty lists, very large numbers.

## 5. Exercises

### Exercise 1: Review a runtime-error fix

Last night's report stopped with `ArithmeticException: / by zero at Progress.average(Progress.java:11)`. The AI proposes wrapping `average` in `try { ... } catch (ArithmeticException e) { return 0; }`, calling it "fully handled". Do you approve?

::::deep[Solution to Exercise 1]
No. The first frame in your code is line 11: `sum / scores.length` on an empty array. The fix turns a runtime error (with a stack trace) into a logic error (silent): a learner with no scores shows an average of 0, which looks like failing.

Root fix: make a business decision for the empty case (return an `OptionalDouble`, or show "no scores yet"), write a test with an empty array, and if you need a fraction use `(double) sum / scores.length`.
::::

### Exercise 2: Pick one of three fixes

`percent(int done, int total)` returns `0.0` for `37, 40`. The AI offers three versions; pick one and reject the others with reasons.

```java
return (double) (done / total) * 100;   // A
return done * 100.0 / total;            // B
return done / total * 100.0;            // C
```

::::deep[Solution to Exercise 2]
Pick **B**: `done * 100.0` is floating point from the start, giving `92.5`. **A** casts *after* integer division: `(double) 0 * 100` is still `0.0`; subtle, because the `double` makes it look fixed. **C** also divides integers first (`37 / 40 == 0`).

Test: `assertEquals(92.5, percent(37, 40), 1e-9)` fails for A and C. With `total == 0`, B returns `NaN` or `Infinity` instead of throwing; guard against it first.
::::

## Summary

- `javac` produces bytecode; `java` runs by class name.
- Three kinds of errors; logic errors are the most dangerous because nothing reports them.
- Reading a stack trace: the first line, then the first frame in your own code.
- `7 / 2 == 3`; numbers that may overflow use `long` or `Math.multiplyExact`.
- Reject fixes that hide exceptions behind a `catch` returning a default.

Read more: [Part 3: Variables and types](/en/posts/bien-va-kieu-du-lieu-java).

## Useful phrases for interviews

- "**javac** compiles source into bytecode; the JVM never sees the `.java` file."
- "A **logic error** is the worst kind because nothing fails; that's what our edge-case tests are for."
- "Both operands are `int`, so this is **integer division** and the fraction is **truncated**."
- "The product **overflowed** `int` and **wrapped around**; promoting one operand to `long` fixes it."
- "`main` is the **entry point**; the JVM calls it before any object exists."
- "I never compare doubles with `==`; I compare them **within a tolerance**."
- "A **compile error** stops the build, a **runtime exception** stops the request, and a logic error stops nothing, which is the scary part."
- "For a quick experiment I run the **source file directly**; for anything real I build a JAR."
