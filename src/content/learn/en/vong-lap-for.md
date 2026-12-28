---
title: The for loop
goal: Make the computer repeat something exactly as many times as you want.
minutes: 12
---

You want to print a "drink some water" reminder for each of the next 5 hours. Copying the `IO.println` line five times works. For 100 hours nobody wants to copy it, and one typo in the message means fixing it in 100 places.

## In plain words

A **loop** tells the computer to run the same piece of code again and again. `for` is the loop to use when you can **count** how many times it should run.

Think of running 5 laps. Before you start, you say "this is lap 1". At the start of each lap you ask "am I still within 5?". After each lap you add one. Those three things are the three parts of a `for`.

## Try it

```java run
void main() {
    for (int hour = 1; hour <= 5; hour++) {
        IO.println("Hour " + hour + ": drink a glass of water");
    }
    IO.println("Done");
}
```

```output
Hour 1: drink a glass of water
Hour 2: drink a glass of water
Hour 3: drink a glass of water
Hour 4: drink a glass of water
Hour 5: drink a glass of water
Done
```

The parentheses hold three parts, separated by semicolons:

| Part | Meaning | When it runs |
| --- | --- | --- |
| `int hour = 1` | Create a counter that starts at 1 | Once, before the first round |
| `hour <= 5` | Keep going while this is true | Before **every** round |
| `hour++` | Add 1 to `hour`, short for `hour = hour + 1` | After **every** round |

The code between the braces `{ }` is the **loop body**. That is the part that repeats.

## Inside the machine

The computer does not know in advance that it will loop 5 times. It takes one step at a time: check the condition, run the body, add to the counter, go back and check again. Step through the lines and watch `i` and `total` change while it adds 1 + 2 + 3.

```java trace
void main() {
    int total = 0;
    for (int i = 1; i <= 3; i++) {
        total = total + i;
    }
    IO.println("Total: " + total);
}
```

```output
Total: 6
```

Two things are worth noticing:

- The `for` line is visited **4 times**, although the body runs only 3 times. On the fourth visit `i` is 4, `4 <= 3` is false, and the program moves on.
- After the loop, `i` is gone. A variable created inside the parentheses of a `for` lives only in that loop. `total` was created outside, so it is still there.

## Common mistakes

**Off by one.** You want 1 to 5 but write `<` instead of `<=`:

```java run
void main() {
    for (int i = 1; i < 5; i++) {
        IO.println(i);
    }
}
```

```output
1
2
3
4
```

When `i` is 5, `5 < 5` is false, so 5 is never printed. When a loop runs once too few or once too many, try the last value by hand.

**Using the counter outside the loop.** The compiler refuses:

```java fails
void main() {
    for (int i = 1; i <= 3; i++) {
        IO.println(i);
    }
    IO.println(i);
}
```

```output
error: cannot find symbol
symbol:   variable i
```

`cannot find symbol` means "I do not know this name". If you need the value after the loop, create the variable **before** the `for`.

## Your turn

Print the multiplication table of a number the user types. One `for` loop and one multiplication are enough.

## Check yourself

::::deep[How many times does `for (int i = 0; i < 4; i++)` run its body, and with which values of `i`?]
4 times, with `i` equal to 0, 1, 2 and 3. When you start at 0 and use `<`, the number on the right is exactly the number of rounds.
::::

::::deep[What happens if you forget `i++`?]
`i` keeps its first value, the condition stays true, and the program never stops. The judge will report a time limit.
::::

::::deep[Why is `total` created before the loop?]
Inside the body, every round would get a new `total` equal to 0, and lose it when the round ends. Created outside, all rounds add to the same variable.
::::

## When an interviewer asks

:::interview[When do you use for, and when while?]{level=junior}
**Use `for` when you know how many times to repeat, `while` when you only know the condition for stopping.**

Going through 10 expenses is 10 rounds, so use `for`. Asking for a password until it is right could take any number of rounds, so use `while`. Either can be rewritten as the other; pick the one that shows your intent faster.
:::
