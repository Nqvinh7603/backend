---
title: Your first program
goal: Make the computer print a few lines, and know what happens to your code before it runs.
minutes: 12
---

Cloud Cafe has just put a screen by its door and wants it to show a greeting and the closing time. Somebody has to write each line for it, and today that is you. There is nothing to install yet: you write the code right here on the page.

## Print text on the screen with IO.println

**Each `IO.println(…)` prints what is in the parentheses, then moves to a new line.**

```java run
void main() {
    // The screen by the door
    IO.println("Welcome to Cloud Cafe");
    IO.println("Open until 22:00 today");
    IO.println("20 + 2");
    IO.println(20 + 2);
}
```

```output
Welcome to Cloud Cafe
Open until 22:00 today
20 + 2
22
```

That was a program: a list of things to do, written in advance for the computer to follow. The text is called code, and the language here is Java.

| In the code | Meaning |
| --- | --- |
| `;` | Ends one instruction, the way a full stop ends a sentence |
| `//` at the start of a line | A note for people. The computer skips it |
| `"20 + 2"` | With quotes it is text, printed as written |
| `20 + 2` | Without quotes it is a sum, worked out before printing |
| `void main()` and `{` `}` | Where the program starts and ends. Copy it as it is, the lesson about methods explains it |

## The ';' expected error when a semicolon is missing

**Leave out one `;` and Java shows you where to add it, but no line runs.**

Beginners often forget it. The code below leaves one out on purpose:

```java fails
void main() {
    IO.println("Welcome to Cloud Cafe")
    IO.println("Open until 22:00 today");
}
```

```output
Main.java:2: error: ';' expected
    IO.println("Welcome to Cloud Cafe")
                                       ^
```

The message says that in the file `Main.java`, on line 2, Java expected a `;` and did not find one. The `^` points at the place where it belongs. The line below was fine, and it was not printed either.

## Java compiles code to bytecode and the JVM runs it

**Java checks and translates the whole file first, and runs it only if there are no errors.**

```mermaid
flowchart LR
    A["Java code"] --> B["Compiler"]
    B --> C["Bytecode"]
    C --> D["JVM"]
    D --> E["Screen"]
```

1. The compiler is a program that reads the whole file and checks it against the rules of Java. One mistake makes it report an error and stop.
2. If all is well, it turns your code into bytecode, short instructions for the JVM.
3. The JVM (Java Virtual Machine) is another program. It reads the bytecode, has the CPU do each step and puts the text on the screen.

The CPU, the part that does the work, only understands machine code: sequences of numbers that each stand for one tiny step. Every kind of CPU has its own, so Java produces bytecode once, and the JVM on each machine turns it into instructions that machine understands.

On SteelReed this happens on a server far away, which sends the result to your browser.

## The cannot find symbol error when upper or lower case is wrong

**To Java, `IO` and `io` are two different names, so the wrong upper or lower case is an error.**

```java fails
void main() {
    io.println("Welcome to Cloud Cafe");
}
```

```output
error: cannot find symbol
symbol:   variable io
```

`cannot find symbol` means Java does not know that name. Check your spelling first.

## Your turn

Print the four lines the exercise asks for, and let the computer work out one of them. "Run examples" shows what your code prints. After "Submit", the judge (the program that checks your work) compares it with the expected answer, line by line.

## Check yourself

::::deep[A program has 10 lines and only the last one is missing its `;`. Do the first nine run?]
No. The compiler checks the whole file before anything runs. As long as one error is left there is no bytecode, so there is nothing to run.
::::

::::deep[What do `IO.println("5 + 5");` and `IO.println(5 + 5);` print, and why do they differ?]
`5 + 5` and `10`. Inside quotes it is text and stays as it is; without quotes it is a calculation.
::::

::::deep[What happens if you delete the `//` at the start of a note?]
The compiler reads the note as a Java instruction. It breaks the rules, so you get an error and the program does not run.
::::

## When an interviewer asks

:::interview[How can one Java program run on both Windows and Linux?]{level=junior}
**Java is compiled to bytecode, and any computer with a JVM can run that bytecode.**

The JVM deals with the differences between computers, which is why each operating system needs its own build of it. The JDK is the toolkit for writing Java, containing the compiler, the JVM and the standard library.
:::
