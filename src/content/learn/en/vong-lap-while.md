---
title: The while loop
goal: Repeat until a condition is met, even when you cannot know how many rounds it takes.
minutes: 12
---

Nam puts 30 thousand đồng in a jar every day and needs at least 100 thousand for a pair of sandals. How many days will that take? `for` wants to know the number of rounds in advance, and the number of rounds is exactly what Nam is asking.

## Keep saving while it is not enough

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

A `while` has a single condition in its parentheses. As long as it is true, the body runs and the computer comes back to ask again. When it is false, the program moves on. The jar is counted in thousands, so `saved < 100` means "not enough yet".

Nam aimed for 100 and ended up with 120. After day three there is 90 in the jar, still too little, so the body runs one more time, all the way through. The computer does not watch `saved` every second. It asks only when it gets back to the `while` line.

Once compiled, this loop is two jumps: if the condition is false, jump past the loop; at the end of the body, jump back to the question. A `for` compiles to the same thing. The two differ only for the person reading.

## Thinking "until", writing "as long as"

In Nam's head the plan is "save until I have 100". Turn that sentence straight into code and you get:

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

An empty jar. `while` reads as "as long as", and at the start `0 >= 100` is already false, so the body never runs. A `while` takes the condition for going on, the opposite of the condition for stopping. To stop when `saved >= 100`, write `saved < 100`.

And this one never stops:

```java
int saved = 0;
int days = 0;
while (saved < 100) {
    days++;
}
```

The days go up and nobody puts money in. `saved` stays 0 and `0 < 100` stays true. After writing a `while`, look through the body for the line that will make the condition false one day. If you cannot find it, something is wrong. Running one by accident does no harm: this site stops a program that takes too long.

## Asking again until the answer fits

You could work out the jar in your head. Not this one: a restaurant asks customers to rate a dish from 1 to 5 stars, and some type 0 and some type 9.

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

This customer typed 0, then 9, then 4. `stars < 1 || stars > 5` means "not a valid number", and while it is not valid the program keeps asking. The line in the body reads into the same `stars` variable, with no `int` in front, which is how the next check can turn out differently.

## Type 0 to finish

Sometimes you are in the middle of the body when you learn that it is time to stop. The expense tracker takes one amount after another, and 0 means there are no more:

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

`break` leaves the loop on the spot. The condition of `while (true)` is always true, so only `break` can end it. The computer leaves before the line that adds, so the 0 is not counted as an expense.

This is convenient, but the reader has to search the body to find out when the loop ends. If a condition fits on the `while` line, put it there.

## Your turn

Put some money in a savings account where each year's interest is added to the balance. Work out how many years it takes to reach the amount you need.

## Check yourself

::::deep[Nam switches to 50 a day. How many times does the loop run, and how much is in the jar?]
Twice, with exactly 100. Back at the `while` line, `100 < 100` is false and the computer stops. With `saved <= 100`, Nam would save for one day too many.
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
