---
title: Reading errors and debugging
goal: Read a Java error message and track down the line that causes it.
minutes: 16
---

Khoa runs a program that works out average daily spending and gets three lines of red text. Khoa does not read them, changes something at random and runs it again. The program still fails. After one more change it fails with a different error. Yet the first three lines already gave the file name, the line number and the reason.

## Read a compile error

A compile error is reported before the program runs. The compiler checks the whole file, and if the code is wrong it reports the error and no line is executed:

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

Read it from the start: the file `Main.java`, line 3, a name it cannot find. The `^` points at the spot, and `symbol` spells out the unknown name, the variable `totl`. Compare it with the line that creates the variable `total` and you see that the letter `a` is missing.

The line number is where the compiler noticed the problem, which can be after the place where you made it. Here line 3 opens a `{` that has no closing `}`:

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

The compiler uses the `}` on line 5 to close the `if`, then reaches the end of the file with `main` still open. When the reported line looks fine, check the lines above it.

One missing character can make the compiler report ten errors. Fix only the first one and compile again; many of the others will be gone.

## Read a stack trace when an exception stops the program

The second kind of error happens while the program is running and is called an exception. This is Khoa's program. No days have been recorded yet, so 90,000 đồng gets divided by 0:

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

The first line says what happened: `ArithmeticException` is an error in a calculation, `/ by zero` is division by 0. The `at` lines say where. The error happened in the method `average`, on line 2, and that method was called from `main`, on line 8.

This list is called a stack trace. It shows the methods that were still running when the error happened, in the order of the stack you met in the lesson [Methods](https://steelreed.com/en/learn/ham/): the most recently called method at the top, `main` at the bottom. Dividing a whole number by 0 has no result to return, so Java stops `average`, then `main`, prints the stack trace and ends the program.

Open line 2 and the formula is fine. The 0 was passed in by `main`. So after the top `at` line, read the lines below it to find where the bad value was passed in.

Sometimes a stack trace opens with names you have never seen:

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

The three lines in the middle are Java's own code. Skip them and go down to the first line with the name of your file, here `Main.java:2`. The text `"35.000"` contains a dot, so it cannot become a whole number.

## Debug a program that gives a wrong result without an error

Spending this month is 1200 thousand đồng, 300 thousand of it on food, which makes 25%. The program reports no error but prints 0%. There is no stack trace, because every instruction ran; the formula you wrote just calculates something other than what you wanted.

The simplest way to find the mistake is to print the value of a variable in the middle of the program:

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

`ratio` is already 0 before the multiplication, so the mistake is in the division above it. When Java divides two whole numbers it drops the fraction, and 300 / 1200 gives 0. Multiply first and then divide, `food * 100 / total`, and you get 25. Remove the `DEBUG` line when you are done.

Finding and fixing mistakes like this is called debugging. Code editors have a tool for it, the debugger. You mark a line, which is called setting a breakpoint. The program pauses there so you can see the values of the variables, and runs one more line each time you click. The step-by-step panels in earlier lessons work the same way. After the next lesson, where you set up your computer, you will try a real debugger.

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
