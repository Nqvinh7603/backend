---
title: Your first program
goal: Make the computer print a few lines, and know what happens to your code before it runs.
minutes: 12
---

A coffee shop wants the screen by its door to show a greeting and the closing time. A computer cannot guess that, so you have to write down each step in a form it can read. There is nothing to install yet: you write the code right here on the page.

## In plain words

A **program** is a list of things to do, written in advance for a computer to follow. The text you write is called **code**. **Java** is a language for writing code, with its own vocabulary and punctuation rules.

A program is like a recipe: you work from top to bottom and finish one step before starting the next. The difference: a cook who spots a gap fills it in, while a computer does exactly what you wrote and nothing more.

## Try it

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

| Part | Meaning |
| --- | --- |
| `void main()` | Where the program starts. The lesson about methods explains each word; for now, copy it as it is. |
| `{` and `}` | The beginning and the end of the list of things to do. |
| `IO.println(…)` | Prints whatever is in the parentheses, then moves to a new line. `println` is short for "print line". |
| `"…"` | Text between double quotes is kept as written. |
| `;` | The end of one instruction, like a full stop. |
| `// …` | A note for people. The computer skips everything from `//` to the end of the line. |

Compare the last two lines. With quotes, `20 + 2` is just text and is printed as it stands. Without quotes it is an addition, so the computer works it out first.

## Inside the machine

The processor (CPU) is the part that does the computing. It understands only **machine code**: sequences of numbers, each standing for one very small action. It cannot read `IO.println`, so your code goes through a few steps.

```mermaid
flowchart LR
    A["Java code"] --> B["Compiler"]
    B --> C["Bytecode"]
    C --> D["JVM"]
    D --> E["Screen"]
```

1. What you type is saved in a file, `Main.java`, called the **source code**.
2. The **compiler** reads the whole file and checks it against the rules of Java. If anything is wrong, it reports an error and stops. **Not a single line has run yet.**
3. If everything is fine, it translates the file into **bytecode**: short instructions meant for the JVM.
4. The **JVM** (Java Virtual Machine) is another program. It reads the bytecode, gets the CPU to do each thing, and sends the text to the screen.

Why not translate straight into machine code? Because each kind of CPU has its own, and Windows and Linux work differently too. Java is translated once, into bytecode, and the JVM on each computer takes care of the rest.

On SteelReed these steps happen on a server, a computer somewhere else, and the result comes back to your browser.

## Common mistakes

**Forgetting a semicolon.**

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

Read it from the left: file `Main.java`, line 2, "I was expecting a `;`". The `^` points at the spot where it belongs.

**Mixing up capital and small letters.** To Java, `IO` and `io` are two different names:

```java fails
void main() {
    io.println("Welcome to Cloud Cafe");
}
```

```output
error: cannot find symbol
symbol:   variable io
```

`cannot find symbol` means "I do not know this name". When you see it, check your spelling first.

## Your turn

Print the four lines the exercise asks for, and let the computer work out one of them. **Run examples** shows what your code prints. After **Submit**, the judge (the program that checks your work) compares it with the expected answer, line by line.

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
