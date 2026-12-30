---
title: Arrays
goal: Keep many values of one type under a single name and go through them with a loop.
minutes: 14
---

Seven variables, `day1`, `day2` and so on to `day7`, hold a week of spending. Adding them up means typing all seven names, and a month would need thirty. A loop is no help, because Java does not let you build a variable name from the word `day` and a number.

## Declare an array and access each box by its index

**An array keeps many values of one type under one name. The first box is number 0, so an array of 3 boxes ends at number 2.**

```java run
void main() {
    int[] spending = {45_000, 30_000, 120_000};
    IO.println("First day: " + spending[0]);

    spending[1] = 35_000;
    IO.println("Days: " + spending.length);

    int total = 0;
    for (int i = 0; i < spending.length; i++) {
        total = total + spending[i];
    }
    IO.println("Total: " + total);
}
```

```output
First day: 45000
Days: 3
Total: 200000
```

| You write | Meaning |
| --- | --- |
| `int[] spending = {…}` | Creates an array of whole numbers with the values in the braces already in it |
| `spending[0]` | The first box. The number in square brackets is called the index |
| `spending[1] = 35_000` | Changes the second box |
| `spending.length` | How many boxes the array has |

In the loop, `i` goes 0, 1, 2, so `spending[i]` is each day's amount in turn. Whether the array has 7 days or 30, the loop stays the same.

If you write `<=` in the condition, the loop asks for box 3, which does not exist:

```java fails
void main() {
    int[] cups = {6, 7, 8};
    for (int i = 0; i <= cups.length; i++) {
        IO.println(cups[i]);
    }
}
```

```output
java.lang.ArrayIndexOutOfBoundsException: Index 3 out of bounds for length 3
```

The first three boxes are printed before the program stops. The compiler gives no warning, because it does not check what `i` will be when the program runs.

## How an array sits in memory and why indexes start at 0

**The boxes sit next to each other and are equally wide, so the computer finds any box with one calculation.**

An `int` box is 4 bytes wide, and a byte is 8 bits:

```text
position of box i = start + i × 4
```

The index says how many boxes away from the first one a box is, so the first is number 0. The drawback is that the number of boxes is fixed at creation. The memory right after the array may already hold something else, so an array cannot grow.

If you do not know the values yet, just say how many boxes you want. This records the glasses of water drunk each day:

```java trace
void main() {
    int[] cups = new int[3];
    cups[0] = 6;
    cups[2] = 8;
    int total = 0;
    for (int i = 0; i < cups.length; i++) {
        total = total + cups[i];
    }
    IO.println(total + " glasses of water");
}
```

```output
14 glasses of water
```

Right after `new`, all three boxes are 0. Nobody filled in day two, so it stays 0.

The step-by-step panel shows `cups` as `#1`, because the array lives in another area of memory called the heap, and the variable only holds where to find it. The lesson [References and null](https://steelreed.com/en/learn/tham-chieu-va-null/) covers this properly.

## Go through an array with a for-each loop

**To read the values, use for-each. When you need the index or want to change a box, use the ordinary `for`.**

```java run
void main() {
    int[] spending = {45_000, 35_000, 120_000};
    int bigDays = 0;
    for (int amount : spending) {
        if (amount > 100_000) {
            bigDays++;
        }
    }
    IO.println("Days above 100 thousand: " + bigDays);
}
```

```output
Days above 100 thousand: 1
```

Read it as "for each `amount` in `spending`". There is no `i`, so you cannot use an index past the last box by mistake.

A for-each loop cannot change the numbers in the array:

```java run
void main() {
    int[] cups = {6, 7, 8};
    for (int cup : cups) {
        cup = 0;
    }
    IO.println(cups[0]);
}
```

```output
6
```

In each round the value in the box is copied into the variable `cup`, so `cup = 0` changes only the copy. To change the array itself, use a `for` with an index and write `cups[i] = 0`.

## Your turn

You get the scores of a group of players. Find the highest score and the position of the player who got it.

## Check yourself

::::deep[Which indexes does `int[] a = new int[5]` have, and what is `a[4]`?]
0 to 4. `a[4]` is the last box and holds 0, because every box of a freshly created number array is 0.
::::

::::deep[Why write `i < cups.length` and not `i < 3`?]
If the array has 5 boxes tomorrow, `cups.length` becomes 5 by itself, while a 3 has to be found and changed by you. Forget it, and the last two boxes are skipped without any error.
::::

::::deep[You need to add day 8 to an array of 7 boxes. Can you?]
Not directly, because the number of boxes was fixed when the array was created. You would create a new array of 8 and copy the values over. In the next stage you will meet `List`, which does that for you.
::::

## When an interviewer asks

:::interview[Is reading an element at any position in an array fast or slow, and why?]{level=junior}
**Fast, and the number of steps does not depend on how long the array is.**

The boxes are next to each other and equally wide, so the position of box `i` takes one multiplication and one addition. Looking for a **value** when you do not know its box is different: you check the boxes one by one, and a longer array takes longer.
:::
