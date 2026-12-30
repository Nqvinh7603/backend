---
title: The while loop
goal: Repeat until a condition is met, even when you cannot know how many rounds it takes.
minutes: 12
---

Nam puts 30 thousand đồng in a jar every day, needs at least 100 thousand for a pair of sandals, and wants to know how many days that will take. `for` suits a number of rounds you know in advance. Here that number is the answer you are looking for, so use `while`.

## A while loop runs as long as its condition is true

**A `while` checks its condition before each run of the body: if it is true the body runs, if it is false the loop ends.**

```java trace
void main() {
    int saved = 0;
    int days = 0;
    while (saved < 100) {
        saved = saved + 30;
        days++;
    }
    IO.println(days + " days, saved " + saved + " thousand");
}
```

```output
4 days, saved 120 thousand
```

`saved` is the money in the jar, in thousands of đồng. After day three there is 90, still less than 100, so the body runs one more time and the result is 120. The condition is not checked partway through the body.

Java compiles the loop into two jumps: if the condition is false, jump out; at the end of the body, jump back to the check. A `for` is the same, only written differently.

## Two while mistakes: it never runs, or it never stops

**After `while` comes the condition for going on, and the body needs a line that will eventually make it false.**

Nam thinks "save until I have 100" and uses "I have 100" as the condition:

```java run
void main() {
    int saved = 0;
    while (saved >= 100) {
        saved = saved + 30;
    }
    IO.println("Saved: " + saved);
}
```

```output
Saved: 0
```

At the start `0 >= 100` is already false, so the body never runs. To stop when `saved >= 100`, write the opposite: `saved < 100`.

The next piece of code never stops, which is called an infinite loop:

```java
int saved = 0;
int days = 0;
while (saved < 100) {
    days++;
}
```

The body adds no money to `saved`, so `0 < 100` is always true. After writing a `while`, look for the line that makes the condition false. If you run one by accident, this site stops the program when it takes too long.

## Use while to ask again until the input is valid

**Read the number once before the loop, then ask and read again as long as it is not valid.**

A restaurant asks customers to rate a dish from 1 to 5 stars. This customer types 0, then 9, then 4:

```java run stdin="0\n9\n4"
void main() {
    IO.println("Rate the dish from 1 to 5 stars:");
    int stars = Integer.parseInt(IO.readln());
    while (stars < 1 || stars > 5) {
        IO.println("Only 1 to 5, try again:");
        stars = Integer.parseInt(IO.readln());
    }
    IO.println("Saved " + stars + " stars");
}
```

```output
Rate the dish from 1 to 5 stars:
Only 1 to 5, try again:
Only 1 to 5, try again:
Saved 4 stars
```

`stars < 1 || stars > 5` means less than 1 or greater than 5. The line in the body that reads a number has no `int` in front because it assigns the new number to the existing variable `stars`, and the next check uses it.

## Use while (true) and break to leave in the middle of a loop

**`break` leaves the loop immediately. Use it when you only find out in the middle of the body that you should stop.**

The expense tracker takes one amount after another, and 0 means there are no more:

```java run stdin="35000\n20000\n0"
void main() {
    int total = 0;
    while (true) {
        int amount = Integer.parseInt(IO.readln());
        if (amount == 0) {
            break;
        }
        total = total + amount;
    }
    IO.println("Total spent: " + total);
}
```

```output
Total spent: 55000
```

The condition of `while (true)` is always true, so only `break` can end it. The computer leaves before the line that adds, so the 0 is not counted as an expense.

If a condition fits on the `while` line, put it there, so the reader does not have to search the body.

## Your turn

Put some money in a savings account where each year's interest is added to the balance. Work out how many years it takes to reach the amount you need.

## Check yourself

::::deep[Nam switches to 50 a day. How many times does the loop run, and how much is in the jar?]
Twice, with exactly 100. Back at the `while` line, `100 < 100` is false and the computer stops. With `saved <= 100`, the loop would run one time too many, giving three days.
::::

::::deep[In the star rating example, what happens if the user types 4 the first time?]
The condition is false at the very first check, so the body never runs. The program goes straight to the line that prints "Saved 4 stars".
::::

::::deep[To print the numbers 1 to 10, would you pick `for` or `while`, and why?]
Pick `for`. You know the number of rounds, and `for` keeps the counter, the condition and the step on one line, so `i++` is hard to forget. A `while` would work too, but it takes longer to read.
::::

## When an interviewer asks

:::interview[What is the difference between while and do-while?]{level=junior}
**`while` checks the condition before running the body; `do-while` runs the body first and checks afterwards.**

So the body of a `while` may never run, while the body of `do { … } while (condition);` runs at least once. `do-while` suits work that must happen once before you can know whether to repeat it, such as showing a menu and waiting for a choice. In real code you will see `while` far more often.
:::
