---
title: The for loop
goal: Make the computer repeat something exactly as many times as you want.
minutes: 12
---

To print a "drink some water" reminder for each of 5 working hours, you can copy the `IO.println` line five times and change the number in each. For a 40-hour week you copy it 40 times. Then you notice a typo in the message, and there are 40 lines to fix.

## The for loop syntax has three parts in parentheses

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

`for` tells the computer to run the code between the braces `{ }` several times. Running something over and over is called a loop, and the part that repeats is the loop body. For 40 hours, change the 5 to 40. If the message has a typo, there is now only one place to fix.

The parentheses hold three parts, separated by semicolons. The first, `int hour = 1`, creates the counter and gives it the value 1. It runs once, before the loop starts. The middle one, `hour <= 5`, is the condition. The computer checks it before every round: if it is true, the loop body runs; if it is false, the loop stops. The last one, `hour++`, runs after every round and adds 1 to the counter. It is short for `hour = hour + 1`.

The comparison in the middle is easy to get wrong. This code should print 1 to 5 but uses `<` instead of `<=`:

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

The 5 is missing. When `i` is 5 the computer checks `5 < 5`, gets false, and stops before printing. When a loop runs one time too many or too few, put the last value of the counter into the condition like this to find the mistake. Programmers usually name the counter `i`, so you will see that name often.

## The for counter grows each round and is gone after the loop

The computer does not work out the number of rounds in advance. It checks the condition, runs the body, increases the counter, and goes back to check the condition again. This code adds 1 + 2 + 3. Step through it and watch `i` and `total`:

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

The computer checks the condition on the `for` line four times, although the body runs only three times. On the fourth check `i` is 4 and `4 <= 3` is false, so the computer leaves the loop and runs the line below it. It needs this last check to know when to stop.

One step later `i` disappears from the variables panel, while `total` is still there. A variable created in the parentheses of a `for` can be used only inside that loop. If you use it outside, the program does not compile:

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

The error `cannot find symbol` means that Java cannot find this name. In the first lesson you saw it because of a small letter where a capital belonged. This time the spelling is right, but the variable `i` no longer exists after the loop. If you need a value after the loop, create its variable before the `for`, as with `total`.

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
