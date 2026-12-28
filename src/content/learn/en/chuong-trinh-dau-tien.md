---
title: Your first program
goal: Make the computer print a few lines, and know what happens to your code before it runs.
minutes: 12
---

Cloud Cafe has just put a screen by its door and wants it to show a greeting and the closing time. The screen has no idea what to say. Somebody has to write each line for it, and today that is you.

There is nothing to install yet: you write the code right here on the page.

## Print text on the screen with IO.println

Run this and see what comes out:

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

That was a program: a list of things to do, written in advance for the computer to follow. The text is called code, and the language it is written in here is Java.

Each `IO.println(…)` tells the computer to print what is in the parentheses and move to a new line. The `;` ends one instruction, the way a full stop ends a sentence. A line starting with `//` is a note for people reading the code, and the computer skips it.

`void main()` and the two braces `{` `}` mark where the program starts and ends. The lesson about methods explains each word. For now, copy it as it is.

Look again at the last two lines of the output. Both say `20 + 2`, but one was printed as written and the other became 22. The quotes make the difference: with them it is text and stays as it is, without them it is a sum, so the computer works it out first.

## The ';' expected error when a semicolon is missing

Beginners often forget the `;`. The code below leaves one out on purpose, so you can see how Java reports it:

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

This message tells you where the mistake is. In the file `Main.java`, on line 2, Java expected a `;` and did not find one. The `^` points at the place where it belongs.

Nothing was printed at all, not even the second line, which was fine. To see why, you need to know which steps Java takes before it runs your code.

## Java compiles code to bytecode and the JVM runs it

The part of the machine that does the work is the CPU, and it cannot read `IO.println`. It only understands machine code, sequences of numbers that each stand for one tiny step. So Java code has to be translated in a few steps:

```mermaid
flowchart LR
    A["Java code"] --> B["Compiler"]
    B --> C["Bytecode"]
    C --> D["JVM"]
    D --> E["Screen"]
```

The first step is done by the compiler, a program that reads the whole file, checks it against the rules of Java and translates it into another form. One mistake is enough to make it report an error and stop. That is why a single missing `;` keeps every line from running.

If all is well, it turns your code into bytecode, short instructions written for the JVM. The JVM (Java Virtual Machine) is another program. It reads the bytecode, has the CPU do each step and puts the text on the screen.

Java does not go straight to machine code because every kind of CPU has its own, and Windows and Linux run programs in different ways. The compiler produces bytecode once, and the JVM on each machine turns it into instructions that machine understands. On SteelReed all of this happens on a server far away, and the result is sent back to your browser.

## The cannot find symbol error when upper or lower case is wrong

Another common beginner mistake is using the wrong upper or lower case in a name:

```java fails
void main() {
    io.println("Welcome to Cloud Cafe");
}
```

```output
error: cannot find symbol
symbol:   variable io
```

`cannot find symbol` means Java does not know that name. To Java, `IO` and `io` are two different names. When you see this message, check your spelling first.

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
