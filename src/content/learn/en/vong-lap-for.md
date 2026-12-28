---
title: The for loop
goal: Make the computer repeat something exactly as many times as you want.
minutes: 12
---

To print a "drink some water" reminder for each of 5 working hours, you can copy the `IO.println` line five times and change the number in each. For a 40-hour week you copy it 40 times. Then you notice a typo in the message, and there are 40 lines to fix.

## One line of code, five reminders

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

`for` tells the computer to run the code between the braces `{ }` again. Running something over and over is called a loop, and the part that repeats is the loop body. For 40 hours, change the 5 to 40. A typo in the message now has one place to be fixed.

The parentheses hold three parts, separated by semicolons. Read them as if you were running laps. `int hour = 1` is what you tell yourself before setting off, "this is lap 1", and you say it once. `hour <= 5` is what you ask before every lap, "am I still within 5?", and while the answer is yes you keep running. `hour++` adds one after each lap. It is short for `hour = hour + 1`.

The comparison in the middle is easy to get slightly wrong. Drop the `=`:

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

The 5 is missing. When `i` is 5 the computer asks `5 < 5`, gets false, and stops before printing. Whenever a loop runs once too often or once too few, try its last value by hand like this and the mistake shows. Programmers usually call the counter `i`, so you will see a lot of it from here on.

## Following the counter

The computer has no idea in advance how many rounds there will be. It asks, runs the body, adds one, and goes back to ask again. This adds 1 + 2 + 3; step through and watch `i` and `total`:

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

Count the visits to the `for` line: four, although the body ran three times. On the fourth visit `i` is 4, `4 <= 3` is false, and the computer moves on. That last question is the only way it can find out that the work is done.

One step later `i` disappears from the panel while `total` is still there. A variable created in the parentheses of a `for` lives only inside that loop. Use its name outside and the compiler refuses:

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

`cannot find symbol` again: no such name. In the first lesson the cause was a small letter where a capital belonged. This time the spelling is right, but the variable is already gone. If you need a value after the loop, create its variable before the `for`, as with `total`.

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
