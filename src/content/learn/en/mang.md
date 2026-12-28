---
title: Arrays
goal: Keep many values of one type under a single name and go through them with a loop.
minutes: 14
---

Seven variables, `day1`, `day2` and so on to `day7`, hold a week of spending. Adding them up means typing all seven names. A month would need thirty, and a loop is no help, because it cannot glue the word `day` to a number and get a variable name.

## Many days under one name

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

`spending` is an array: a row of boxes of the same type that share one name. Its type is written `int[]`, read "array of whole numbers". The braces create the array with three values already in it.

To point at one box, write the array's name with the box number in square brackets, the way you would give a row of lockers and a locker number. That number is the index, and the first box is number 0. So `spending[1] = 35_000` changes the second day. `spending.length` tells you how many boxes there are.

Now a loop has something to work with. `i` goes 0, 1, 2 and `spending[i]` is each day in turn. For a week or a month, those three lines stay the same.

Counting from 0 means an array of 3 boxes ends at number 2. There is no box 3, and `<=` walks right into it:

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

`Index 3 out of bounds for length 3`: you asked for box 3, and the array is only 3 long. The first three boxes are printed as usual before the program breaks. The compiler could not stop this, because the value of `i` is known only while the program runs.

## Why the first box is number 0

The boxes of an array sit right next to each other in memory, all equally wide. An `int` box is 4 bytes wide, and a byte is 8 bits. The computer only remembers where the array starts and works out the rest:

```text
position of box i = start + i × 4
```

That makes the index a distance from the first box, and the first box is 0 boxes away from itself. Reaching box one million takes one calculation, just like reaching the first.

Sitting so close together has a price. The memory right after the array may already hold something else, so an array cannot grow. The number of boxes is settled when you create it, and you can neither add nor remove one later.

If you do not know the values yet, just say how many boxes you want. This creates 3 to record the glasses of water drunk each day:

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

Fresh from `new`, all three boxes are 0. Nobody filled in day two, so it stays 0 and the total is 14.

In the step-by-step panel, `cups` shows `#1` rather than the numbers. The array lives in another area of memory called the heap, and the variable only holds the way to it. The lesson [References and null](https://steelreed.com/en/learn/tham-chieu-va-null/) covers this properly.

## When only the value matters

To count the days above 100 thousand, you do not care which box each one is in. Java has a shorter form for that, called for-each:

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

Read it as "for each `amount` in `spending`". There is no `i`, so there is no last box to run past. Reach for this one first, and go back to the ordinary `for` when you need the index.

What it cannot do is change the array:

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

In each round the value in the box is copied into the variable `cup`. `cup = 0` changes the copy, and the box still holds 6. To change the array itself, use a `for` with an index and write `cups[i] = 0`.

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
