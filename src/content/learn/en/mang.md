---
title: Arrays
goal: Keep many values of one type under a single name and go through them with a loop.
minutes: 14
---

You store a week of spending in `day1`, `day2` and so on up to `day7`. Adding them up means typing all seven names. A month needs 30 variables, and a loop cannot help, because it has no way to build the name `day` plus a number.

## In plain words

An **array** is a row of boxes of the same type that share one name. Each box has a number called its **index**, and counting starts at 0.

Picture a row of lockers. The row has one name and every locker has a number. To get your bag, you give the row and the number. An array works the same way, except that the first locker is number 0.

## Try it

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

| Code | Meaning |
| --- | --- |
| `int[] spending` | A variable that holds an array of whole numbers |
| `{45_000, 30_000, 120_000}` | Create the array with three values in it |
| `spending[0]` | The first box. Read it or assign to it like any variable |
| `spending.length` | How many boxes there are, written without parentheses |

If you do not know the values yet, `new int[7]` creates the array without them: seven boxes, all of them 0. The number of boxes is fixed at that moment. You cannot add or remove one later.

When you need each value but not its index, there is a shorter form called **for-each**. Read it as "for each `amount` in `spending`":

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

## Inside the machine

The boxes of an array sit **right next to each other** in memory, and all have the same width. An `int` box is 4 bytes wide (1 byte is 8 bits). The machine remembers where the array starts and works out where each box is:

```text
position of box i = start + i × 4
```

So an index is **the distance from the first box**. The first box is 0 boxes away from itself, which is why its number is 0. Thanks to this sum, reaching box one million takes one calculation, the same as reaching the first. It is also why an array cannot grow: its boxes must stay together, and the memory right after it may already hold something else.

Step through the lines and watch `i` move along the boxes:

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

The variable `cups` shows `#1` rather than the numbers. An array is an object that lives in another area of memory called the heap, and the variable only holds the way to it. The lesson [References and null](https://steelreed.com/en/learn/tham-chieu-va-null/) covers this properly.

## Common mistakes

**Going past the last box.** In an array of 3 boxes, the last one is number 2:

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

The message gives you both numbers: you asked for box 3, and the length is only 3. The code compiles and fails only when it runs, because the value of `i` is not known before that. Change `<=` to `<`.

**Assigning to the for-each variable and expecting the array to change.**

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

In every round, the value in the box is copied into the variable `cup`. You change the copy and the box stays as it was. To change the array, use a `for` with an index and assign `cups[i] = 0`.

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
