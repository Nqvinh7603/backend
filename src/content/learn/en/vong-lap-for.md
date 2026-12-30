---
title: The for loop
goal: Make the computer repeat something exactly as many times as you want.
minutes: 12
---

To print a "drink some water" reminder for each of 5 working hours, you can copy the `IO.println` line five times. For a 40-hour week you copy it 40 times, and a typo in the message means 40 lines to fix.

## The for loop syntax has three parts in parentheses

**`for` runs the code in `{ }` several times. The three parts in parentheses say where to start, when to stop and how much to add.**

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

Running something over and over like this is called a loop, and the part that repeats is the loop body.

| Part | What it does | When it runs |
| --- | --- | --- |
| `int hour = 1` | Creates the counter, with the value 1 | Once, before the loop starts |
| `hour <= 5` | The condition: if true, the body runs; if false, the loop stops | Before every round |
| `hour++` | Adds 1 to the counter, short for `hour = hour + 1` | After every round |

The comparison is easy to get wrong. This code should print 1 to 5 but uses `<` instead of `<=`. The name `i` is the usual one for a counter:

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

When `i` is 5, `5 < 5` is false, so the computer stops before printing. When a loop runs one time too many or too few, put the last value of the counter into the condition like this to find the mistake.

## The for counter grows each round and is gone after the loop

**The computer checks the condition before every round and never works out the number of rounds in advance. The counter exists only inside the loop.**

This code adds 1 + 2 + 3. Step through it and watch `i` and `total`:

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

The body runs three times, but the condition is checked four times. On the fourth check `i` is 4 and `4 <= 3` is false, which is how the computer knows to stop.

After that `i` disappears from the variables panel, while `total` is still there. If you use `i` outside the loop, the program does not compile:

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

`cannot find symbol` means that Java cannot find this name, here because `i` no longer exists. If you need a value after the loop, create its variable before the `for`, as with `total`.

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
