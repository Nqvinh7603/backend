---
title: "Java basics: Hello World, compiling, the three kinds of errors and the first exercises"
description: "Write your first Java program, then break it in three ways: a missing semicolon, a division by zero, and a division that gives 0% without a word. With how to read each kind of error message."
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
Java reports errors at two moments: while it compiles your code and while the code runs. Both name the file and the line, so reading the message carefully gets you most of the way. A third kind says nothing: the program runs smoothly and gives a wrong result, like 37 divided by 40 giving 0. To catch that one, work out the answer yourself first and compare.
:::

::::sheet
### The structure of a Java program: class and main
A Java program starts at its **`main`** method. Before Java 25, `main` had to be a `static` method in a class, because the JVM calls it before any object exists. Since Java 25 a small program only needs `void main()`.

```java
public class Greeting { // Greeting.java
  public static void main(String[] args) {
    System.out.print("2 + 3 = "); // no newline
    System.out.println(2 + 3); // then newline
  }
}
```

### Compiling with javac and running with java
`javac` turns `.java` files into **bytecode** `.class` files for the JVM. `java` starts the JVM and runs a class by name.

- `javac Greeting.java` creates `Greeting.class`
- `java Greeting` runs that class
- `java Greeting.java` compiles in memory and runs (Java 11+)
- For a class in a package, type `java com.vinhnq.demo.Greeting`

### Compile errors, runtime errors and logic errors
The later an error is found, the more work it takes to fix. Java doesn't report a **logic error**, so work out the answer first and compare.

| Kind | Found when | Example |
| --- | --- | --- |
| Compile | Code is being compiled | Missing `;`, typo in a name |
| Runtime | The program is running | `1 / 0`, a call on `null` |
| Logic | Java doesn't find it | Integer division in an average |

### Integer division and int overflow
Dividing two `int`s drops the fraction. If a product needs more than 32 bits, the `int` **overflows** to a wrong number and Java reports no error.

```java
int a = 7 / 2;        // 3
double b = 7.0 / 2;   // 3.5
double c = 1 / 3;     // 0.0: int division first
int n = 1_000_000 * 1_000_001; // negative
long m = 1_000_000L * 1_000_001; // correct
Math.multiplyExact(x, y); // throws on overflow
```

### Division by zero and comparing doubles
Dividing an integer by zero throws an error, but dividing a `double` doesn't. A `double` can't store most decimals exactly, so don't compare with `==`.

- `1 / 0` throws `ArithmeticException`
- `1.0 / 0` gives `Infinity`, `0.0 / 0` gives `NaN`
- Compare with `Math.abs(a - b) < 1e-9`

### Remember
- The file name must match the `public` class.
- The `java` command takes a class name, not a `.class` file.
- Logic errors are the hardest to notice, as Java reports nothing.
- Division keeps the fraction if one number is a `double`.
### Interview points
- Why is `main` `public static`? → The JVM calls it from outside the class, before any object exists.
- What is `7 / 2`? → It is 3, because both are integers; `7.0 / 2` gives 3.5.
- Why is the product of two positives negative? → The `int` overflowed; use `long`.
### Common mistakes
- Typing `java Greeting.class` and getting "could not find or load main class".
- Writing `4 * (1 - 1/3 + 1/5)` and getting exactly 4.
- Comparing two `double`s with `==` and getting the wrong answer.
::::

The progress page of an online course shows 0% for every learner for a whole week, including people who finished 37 of 40 lessons. There is no error message anywhere. The cause is one division, and you will type that same division in a moment. First we need a program that runs.

Create a file named `Hello.java` with three lines:

```java
void main() {
    IO.println("Hello");
}
```

`main` is where the program starts, and the machine works through the lines between the two curly braces one by one. `IO.println` prints a line of text on the screen. Open a terminal in the folder with the file, type `java Hello.java`, and you will see `Hello`. This short form needs Java 25; if you haven't installed it, see [part 1](https://steelreed.com/en/posts/java-co-ban/).

## Compile error: a missing semicolon

Delete the `;` on line 2 and run it again:

```text
Hello.java:2: error: ';' expected
    IO.println("Hello")
                       ^
1 error
error: compilation failed
```

Read it from left to right: file `Hello.java`, line 2, a `;` was expected. The `^` points at the exact spot. Not a single line of the program has run. Java first has to translate your file into a form the machine understands, a step called compiling, and it stopped there.

Compile errors are the easiest to fix, because Java shows you where they are and the fix usually takes seconds. Sometimes you get a dozen at once. Fix the top one and compile again, since the later ones are often caused by it.

## Runtime error: division by zero and reading the stack trace

The next program works out an average score. Save it as `Diem.java`:

```java
void main() {
    int[] scores = {};              // no scores yet
    IO.println(average(scores));
}

int average(int[] scores) {
    int sum = 0;
    for (int s : scores) sum += s;  // add up the scores
    return sum / scores.length;     // divide by how many there are
}
```

`int` is a whole number, and `int[]` is a row of whole numbers. `average` is a method: hand it the scores and it gives back their average. This compiles, but running it fails:

```text
Exception in thread "main" java.lang.ArithmeticException: / by zero
	at Diem.average(Diem.java:9)
	at Diem.main(Diem.java:3)
```

The row of scores is empty, so `scores.length` is 0, and a whole number can't be divided by 0. Java stops the program and hands you an exception, which is a report of what went wrong. An error that happens while the program runs is called a runtime error. It only happens when the data that triggers it arrives, so it can take months before anyone sees it.

Read the report from top to bottom. The first line says what happened. The first `at` line is where it happened, line 9 in `average`. The next `at` line is the place that called `average`. The whole block is called a stack trace. In a bigger program the top `at` lines may begin with `java.base/`; that is Java's own code, so skip down to the first line with the name of your file. Open that line and look at it before you paste the whole block into an AI.

## Logic error: dividing two integers

Now for the division from the beginning, in `Progress.java`:

```java
double percent(int done, int total) {
    return done / total * 100;
}

void main() {
    IO.println(percent(37, 40));   // 0.0
}
```

`double` is a number type with a fractional part, so at a glance this looks fine. But Java works out `done / total` first, and both of those are whole numbers. A whole number divided by a whole number gives a whole number and the fraction is dropped, so 0.925 becomes 0. Multiply that by 100 and it is still 0.

The fix is to bring in a number with a fraction from the start: `done * 100.0 / total` gives `92.5`.

This kind is called a logic error. Java did exactly what you wrote, and it has no way to know you wanted something else. Only you can catch it, by working out the answer to one example beforehand and comparing. Pick an example of someone who is only partly done, because for someone who finished 40 of 40, this wrong code still gives 100.

Here is another logic error you will meet soon: an `int` only holds numbers up to 2,147,483,647, so `1_000_000 * 1_000_001` prints `-726379968`. Write `Math.multiplyExact(1_000_000, 1_000_001)` and the program stops with `ArithmeticException: integer overflow`. When the program stops, you know there is something to fix; a wrong number that carries on is very hard to notice. [Part 3](https://steelreed.com/en/posts/bien-va-kieu-du-lieu-java/) explains the limits of `int` in detail.

## public static void main in code before Java 25

Code from before Java 25, and most code at work, has a much longer opening:

```java
public class Greeting {
    public static void main(String[] args) {
        System.out.println("Hello");
    }
}
```

It does the same job as `Hello.java`. A `class` is the frame that holds code; in the short form Java builds that frame for you. A class marked `public` must be in a file with the same name, capital letters included. Get it wrong and `javac` says `class Greeting is public, should be declared in a file named Greeting.java`.

Real projects also separate compiling from running: `javac Greeting.java` creates `Greeting.class`, then `java Greeting` runs it. The second command takes the name of the class, so typing `java Greeting.class` gets you `Could not find or load main class Greeting.class`.

```mermaid
flowchart LR
  SRC["Greeting.java"] -->|"javac"| BC["Greeting.class"]
  BC -->|"java Greeting"| JVM["JVM runs main"]
  SRC -.->|"cheapest"| E1["Compile error"]
  JVM -.->|"with a stack trace"| E2["Runtime error"]
  JVM -.->|"silent, most expensive"| E3["Logic error"]
```

The JVM in the diagram is the program that reads the `.class` file and runs it.

## Exercises

### Exercise 1: A try-catch fix for the division by zero

You give an AI the `/ by zero` error from `Diem.java`. It wraps the body of `average` in `try { ... } catch (ArithmeticException e) { return 0; }`, which means "if dividing by zero fails, return 0", and calls it "fully handled". You run it again and the error is indeed gone. Do you accept the fix?

::::deep[Solution to Exercise 1]
No. A runtime error with a line number and a reason has become a logic error that nobody sees. A learner who hasn't taken a test now has an average of 0, which looks like a bad grade.

Answer the real question first: what should the screen show for someone with no scores? If it is "no scores yet", check `scores.length == 0` at the top of the method and deal with that case separately. While you are there, an average usually has a fraction, so make the last line `(double) sum / scores.length` and let the method return `double`.
::::

### Exercise 2: Fix the integer division that gives 0.0

`percent(37, 40)` gives `0.0`. An AI offers three fixes. Guess the result of each one first, then run them.

```java
return (double) (done / total) * 100;   // A
return done * 100.0 / total;            // B
return done / total * 100.0;            // C
```

::::deep[Solution to Exercise 2]
Pick B. `done * 100.0` already has a fractional part, and dividing keeps it, so you get `92.5`.

A is the easiest to get wrong, because it says `double`. The parentheses make Java finish the whole-number division before converting, and by then only 0 is left. C also divides whole numbers first.

B still misses one case: a course with no lessons yet has a `total` of 0. Dividing by zero with fractional numbers doesn't fail, it gives `NaN` (not a number), and that is what the screen will show. Check `total == 0` before dividing.
::::

## Useful phrases for interviews

- "**javac** compiles source into bytecode; the JVM never sees the `.java` file."
- "A **logic error** is the worst kind because nothing fails; that's what our edge-case tests are for."
- "Both operands are `int`, so this is **integer division** and the fraction is **truncated**."
- "The product **overflowed** `int` and **wrapped around**; promoting one operand to `long` fixes it."
- "`main` is the **entry point**; the JVM calls it before any object exists."
- "I never compare doubles with `==`; I compare them **within a tolerance**."
- "A **compile error** stops the build, a **runtime exception** stops the request, and a logic error stops nothing, which is the scary part."
- "For a quick experiment I run the **source file directly**; for anything real I build a JAR."
