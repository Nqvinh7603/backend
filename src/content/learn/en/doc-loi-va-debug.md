---
title: Reading errors and debugging
goal: Read a Java error message and track down the line that causes it.
minutes: 16
---

The screen fills with red text. Many people skim it and start changing things at random. Yet that text already contains the file name, the line number and the reason.

## In plain words

A program goes wrong in three ways:

| Kind | What you see | Where to look |
| --- | --- | --- |
| It does not compile | Not a single line has run | The compiler's message |
| It throws an error while running | It runs for a bit, then stops, with the word `Exception` | The list of methods that were running at that moment |
| It finishes with a wrong answer | No message at all | The values of your variables, step by step |

Finding and fixing mistakes is called **debugging**.

## Try it

**Kind 1: it does not compile.** Line 3 has a typo:

```java fails
void main() {
    int total = 75_000;
    IO.println(totl);
}
```

```output
Main.java:3: error: cannot find symbol
    IO.println(totl);
               ^
  symbol:   variable totl
  location: class Main
1 error
```

- `Main.java:3` is the file and the line number.
- `cannot find symbol` is the reason: there is a name the compiler does not know. The `^` points to it.
- `symbol` tells you which name: the variable `totl`. Compare it with the line that creates the variable and the typo shows.

**Kind 2: it throws an error while running.** This divides 90,000 đồng by 0 days:

```java fails
int average(int total, int days) {
    return total / days;
}

void main() {
    int total = 90_000;
    int days = 0;
    IO.println("Average: " + average(total, days));
}
```

```output
Exception in thread "main" java.lang.ArithmeticException: / by zero
	at Main.average(Main.java:2)
	at Main.main(Main.java:8)
```

- The first line says **what** happened: an `ArithmeticException` is an error in a calculation, and `/ by zero` means division by 0.
- The `at` lines say **where**. The top one is where it blew up: the method `average`, line 2.
- The one below is where that method was called: `main`, line 8.

It blew up on line 2, but the formula there is fine: the 0 came from `main`. Read from the top down and ask where the bad value came from.

**Kind 3: a wrong answer.** Food is 300 out of a total of 1200, which should be 25%. The program prints 0%. A crude method that works very well is to print a variable halfway through.

```java run
void main() {
    int food = 300;
    int total = 1_200;
    int ratio = food / total;
    IO.println("DEBUG ratio = " + ratio);
    int percent = ratio * 100;
    IO.println("Food is " + percent + "%");
}
```

```output
DEBUG ratio = 0
Food is 0%
```

`ratio` is already wrong before the multiplication, because dividing two whole numbers drops the fraction. Change it to `food * 100 / total`: multiply first, then divide. Remove the `DEBUG` line once you are done.

## Inside the machine

The list of `at` lines is called a **stack trace**. It is the stack of compartments from the lesson [Methods](https://steelreed.com/en/learn/ham/), recorded at the moment of the error: the newest at the top, `main` at the bottom.

When asked to divide by 0, the machine has no number to give back. It abandons `average`, then `main` as well, because neither method offers to handle the error. With the stack empty, the program stops and prints the list.

Kind 3 has no stack trace, because the machine carried out every instruction you wrote. The instruction was just not what you meant.

Code editors come with a **debugger**, which saves you from printing every variable. You mark a line, called a **breakpoint**. The program pauses there, shows you the variables, then moves on one line at a time as you click. The line-by-line panels in earlier lessons work the same way.

## Common mistakes

**Trusting the line number completely.** The compiler reports where it **noticed** the problem, which can be after the place where you made it. Here line 3 opens a `{` that is never closed:

```java fails
void main() {
    int total = 5;
    if (total > 3) {
        IO.println(total);
}
```

```output
Main.java:5: error: reached end of file while parsing
```

The `}` on line 5 gets matched with the `if`, so the file ends while `main` is still open. When the reported line looks fine, look above it. When there are several errors, fix the **first** one and compile again, because one missing character can cause a string of false errors.

**Giving up on a stack trace full of strange names.** The top lines can be Java's own code:

```java fails
void main() {
    int amount = Integer.parseInt("35.000");
    IO.println(amount);
}
```

```output
Exception in thread "main" java.lang.NumberFormatException: For input string: "35.000"
	at java.base/java.lang.NumberFormatException.forInputString(NumberFormatException.java:67)
	at java.base/java.lang.Integer.parseInt(Integer.java:565)
	at java.base/java.lang.Integer.parseInt(Integer.java:662)
	at Main.main(Main.java:2)
```

Go down from the top until you reach the first line with **your own file name**. Here it is `Main.java:2`: the text contains a dot, so it cannot become a whole number.

## Your turn

The spending report below has exactly 3 mistakes: one makes it stop halfway, two give a wrong answer. Take them one at a time. Some only show up after you have fixed the one before.

## Check yourself

::::deep[A stack trace has two lines: `at Main.average(Main.java:2)`, then `at Main.main(Main.java:8)`. Which method called which?]
`main` called `average`, on line 8. The top line is the method that was running when the error happened, and the line right below is where it was called.
::::

::::deep[Why does the division by 0 above still compile?]
The compiler checks how the code is written and the types it uses; it does not try the program out. Only a run reveals that `days` is 0.
::::

::::deep[A program prints a wrong total and reports no error. Where do you start?]
Pick a small input that you can work out by hand. Print the variables halfway through and compare them with your own numbers. The first place where they differ is the place to study.
::::

## When an interviewer asks

:::interview[A program gives a wrong result. How do you find the bug?]{level=junior}
**Find a small input that makes it happen every time, then narrow it down to the first line that produces a wrong value.**

Put a breakpoint or a print around the middle. If the value is still right there, the bug is after that point; if it is already wrong, the bug is before it. Fix it only once you understand the cause, and run the same input again to confirm.
:::
