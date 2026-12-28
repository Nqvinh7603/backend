---
title: The while loop
goal: Repeat until a condition is met, even when you cannot know how many rounds it takes.
minutes: 12
---

Nam puts 30 thousand đồng in a jar every day and needs at least 100 thousand for a pair of sandals. Nam wants to know how many days that will take. `for` suits a number of rounds you know in advance, but here that number is the answer you are looking for, so use `while`.

## A while loop runs as long as its condition is true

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

A `while` has a single condition in its parentheses. If it is true, the computer runs the body and comes back to check again. If it is false, the computer leaves the loop. `saved` is the money in the jar, in thousands of đồng, so `saved < 100` means there is not enough yet.

Nam needed 100, but the result is 120. After day three there is 90 in the jar, still not enough, so the body runs one more time. The computer checks the condition only when it gets back to the `while` line, not partway through the body.

When compiled, this loop becomes two jumps: if the condition is false, jump past the loop; at the end of the body, jump back to the check. A `for` is compiled the same way, so the two differ only in how you write them.

## Two while mistakes: it never runs, or it never stops

Nam thinks of the plan as "save until I have 100". If you use "I have 100" as the condition of the `while`, you get this incorrect code:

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

The result is 0. `while` means "repeat as long as the condition is true". At the start `0 >= 100` is already false, so the body never runs. A `while` takes the condition for going on, the opposite of the condition for stopping. To stop when `saved >= 100`, write `saved < 100`.

The next piece of code never stops, which is called an infinite loop:

```java
int saved = 0;
int days = 0;
while (saved < 100) {
    days++;
}
```

The body increases `days` but adds no money to `saved`, so `saved` is always 0 and `0 < 100` is always true. After writing a `while`, look in the body for the line that will eventually make the condition false. Without it, the loop usually runs forever. If you run one by accident, this site stops the program when it takes too long.

## Use while to ask again until the input is valid

Here nobody can work out the number of rounds in advance: a restaurant asks customers to rate a dish from 1 to 5 stars, and some type 0 and some type 9.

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

This customer typed 0, then 9, then 4. The condition `stars < 1 || stars > 5` means less than 1 or greater than 5, so the number is not valid and the program asks again. The line in the body that reads a number has no `int` in front because it assigns the new number to the existing variable `stars`, and the next check uses that new number.

## Use while (true) and break to leave in the middle of a loop

Sometimes the program only finds out in the middle of the loop body that it should stop. For example, the expense tracker takes one amount after another, and the user types 0 when there are no more:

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

`break` leaves the loop immediately, and the remaining lines of the body do not run. The condition of `while (true)` is always true, so only `break` can end it. The computer leaves before the line that adds, so the 0 is not counted as an expense.

This is convenient, but the reader has to search the body to find out when the loop ends. If a condition fits on the `while` line, put it there.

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
