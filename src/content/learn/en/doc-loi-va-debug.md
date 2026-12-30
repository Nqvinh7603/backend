---
title: Reading errors and debugging
goal: Read a Java error message and track down the line that causes it.
minutes: 16
---

Khoa runs a program that works out average daily spending and gets three lines of red text. Khoa does not read them, changes something at random, runs it again and still gets an error. Yet those three lines already gave the file name, the line number and the reason.

## Read a compile error

**A compile error is reported before the program runs, with the file name, the line number and the reason.**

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

| Message | Meaning |
| --- | --- |
| `Main.java:3` | The file `Main.java`, line 3 |
| `cannot find symbol` | It cannot find this name |
| The `^` | The spot with the problem |
| `variable totl` | The unknown name is the variable `totl`, with an `a` missing |

The line number is where the compiler noticed the problem, which can be after the place where you made it. Here line 3 opens a `{` that is never closed:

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

The `}` on line 5 closes the `if`, so `main` is still open when the file ends.

- When the reported line looks fine, check the lines above it.
- One missing character can cause ten errors. Fix the first one and compile again; many of the others will be gone.

## Read a stack trace when an exception stops the program

**A stack trace tells you what went wrong and on which line. Find the first line with the name of your file.**

An error that happens while the program is running is called an exception. Khoa has recorded no days yet, so 90,000 đồng gets divided by 0:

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

| Line | Meaning |
| --- | --- |
| `ArithmeticException: / by zero` | An error in a calculation: division by 0 |
| `at Main.average(Main.java:2)` | It happened in the method `average`, line 2 |
| `at Main.main(Main.java:8)` | `main` called that method on line 8 |

A stack trace lists the methods still running when the error happened, the most recently called at the top, like the stack in the lesson [Methods](https://steelreed.com/en/learn/ham/). After printing it, the program ends.

The formula on line 2 is fine; the 0 was passed in by `main`. So read on through the `at` lines below to find where the bad value came from.

Sometimes a stack trace opens with names you do not know:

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

The three lines in the middle are Java's own code, so skip them. Your line is `Main.java:2`: the text `"35.000"` contains a dot, so it cannot become a whole number.

## Debug a program that gives a wrong result without an error

**When the result is wrong but there is no error, print a variable halfway through to see where it goes wrong.**

Spending this month is 1200 thousand đồng, 300 thousand of it on food, which makes 25%. The program prints 0%. There is no stack trace, because every instruction ran; only the formula is wrong.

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

1. `ratio` is already 0 before the multiplication, so the mistake is in the division above it.
2. When Java divides two whole numbers it drops the fraction: 300 / 1200 gives 0.
3. Multiply first and then divide, `food * 100 / total`, and you get 25.
4. Remove the `DEBUG` line when you are done.

Finding and fixing mistakes like this is called debugging. Code editors have a tool for it, the debugger: the program pauses at a line you mark (a breakpoint) so you can see the variables, then runs on line by line. You will try one after the next lesson.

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
