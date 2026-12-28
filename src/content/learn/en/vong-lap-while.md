---
title: The while loop
goal: Repeat until a condition is met, even when you cannot know how many rounds it takes.
minutes: 12
---

You ask a customer to rate a dish from 1 to 5 stars. One person types 0, another types 9. You have to keep asking until the number is valid, and you cannot know how many times that will be. `for` wants a number to count to. Here, all you have is a condition.

## In plain words

`while` repeats a piece of code **as long as its condition is true**. Once the condition is false, it stops.

It works like seasoning soup: while it is still bland, add a pinch of salt and taste again. Nobody decides the number of pinches in advance. Each taste is one check of the condition.

## Try it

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

In this run the user typed 0, then 9, then 4.

- `stars < 1 || stars > 5`: the number is below 1 **or** above 5, so it is not valid yet. As long as it is not valid, keep asking.
- The line `stars = …` in the body reads a new number into **the same variable**. That is what allows the next check to give a different answer.

Sometimes you only find out that it is time to stop in the middle of the body. That is what `break` is for: it means "leave the loop now".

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

The condition of `while (true)` is always true, so only `break` can end it. Typing 0 means there are no more expenses, and that 0 is never added to the total.

## Inside the machine

You put 30 thousand đồng in a jar every day and want at least 100 thousand. Step through the lines to see when the computer decides to stop.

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

The computer does not keep an eye on `saved` all the time. It checks the condition only **at the `while` line**, before each round. So the body always runs to its end before the next check.

When the code is compiled, a loop becomes two jumps. The first sits at the check: if the condition is false, jump past the loop. The second sits at the end of the body: jump back to the check. A `for` compiles to the same shape. The two differ in what a reader sees, not in what the machine does.

## Common mistakes

**Forgetting to change the variable in the condition.** This never stops:

```java
int saved = 0;
int days = 0;
while (saved < 100) {
    days++;
}
```

`saved` stays 0, so `0 < 100` is always true. After writing a `while`, look in the body for the line that can make the condition false. If you run one by accident, no harm done: this site stops a program that takes too long.

**Writing the stopping condition instead of the repeating one.** You think "loop **until** I have 100", and write exactly that:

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

`while` means "as long as", not "until". At the start `0 >= 100` is false, so the body never runs. To stop when `saved >= 100`, write the opposite: `saved < 100`.

## Your turn

Put some money in a savings account where each year's interest is added to the balance. Work out how many years it takes to reach the amount you need.

## Check yourself

::::deep[You save 30 a day and aim for 100. Why does it end at 120 and not 100?]
After day three `saved` is 90, still below 100, so one more round runs. That round adds the full 30. The condition is checked only before a round, never halfway through.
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
