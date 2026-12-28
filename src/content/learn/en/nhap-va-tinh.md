---
title: Input and arithmetic
goal: Read what the user types, turn it into numbers, and calculate the right result.
minutes: 15
---

An sells peach tea at 25,000 đồng a glass. The first customer buys 3, so An writes a program with 25,000 and 3 in it and gets 75,000. The next one buys 5, and An opens the code to turn the 3 into a 5. By the tenth customer, An would like the program to ask.

## Three questions, one bill

In this run An types `Peach tea`, `25000` and `3`. The output box shows only what the program prints, not what An types.

```java run stdin="Peach tea\n25000\n3"
void main() {
    IO.println("Which drink?");
    String item = IO.readln();
    IO.println("Price of one?");
    int price = Integer.parseInt(IO.readln());
    IO.println("How many?");
    int quantity = Integer.parseInt(IO.readln());

    int total = price * quantity;
    IO.println(item + ": " + total + " đồng");
}
```

```output
Which drink?
Price of one?
How many?
Peach tea: 75000 đồng
```

At `IO.readln()` the computer stops and waits. An types a line and presses Enter, and that line is handed to the program. Whatever a program receives from outside is called input.

Input always arrives as text, even when it is nothing but digits. To the computer, a freshly typed `"25000"` is like a phone number on a piece of paper: five digits in a row that you cannot multiply yet. `Integer.parseInt(…)` takes that text and gives back an `int`. In `Integer.parseInt(IO.readln())` the part inside the parentheses goes first, so a line is read and then converted. If you need a `long`, there is `Long.parseLong(…)`.

`*` multiplies. The `+` on the last line, though, adds nothing. As soon as one side is a `String`, it joins the two sides into one piece of text. That is where many odd-looking totals come from:

```java run
void main() {
    IO.println("Total: " + 2 + 3);
    IO.println("Total: " + (2 + 3));
}
```

```output
Total: 23
Total: 5
```

Java works from left to right. In the first line `"Total: "` is joined with 2 to make text, and that text is joined with 3. With parentheses, the addition happens first.

## Somebody types 45.000

An copies a price from the sign, dot included:

```java fails stdin="45.000"
void main() {
    int amount = Integer.parseInt(IO.readln());
    IO.println(amount);
}
```

```output
java.lang.NumberFormatException: For input string: "45.000"
```

The program stops on that line. `NumberFormatException` means the text is not in the form of a number, and the message repeats exactly what was typed. `parseInt` accepts no dots and no spaces.

The compiler did not object this time, because it cannot know what An is going to type. The error exists only while the program runs. Catching errors like this comes in stage 2; until then, type numbers with nothing in between.

## 100,000 đồng between three people

Step through and notice that `text` has quotes and `total` does not:

```java trace stdin="100000"
void main() {
    String text = IO.readln();
    int total = Integer.parseInt(text);
    int people = 3;
    int each = total / people;
    int left = total % people;
    IO.println("Each pays " + each + ", left over " + left);
}
```

```output
Each pays 33333, left over 1
```

`text` is six characters, and each one is kept in memory as a code number. The character `1`, for example, is number 49. `parseInt` goes through the digits and works out the real number.

100,000 divided by 3 is 33,333.33…, yet `each` is just 33333. When Java divides two whole numbers it throws away everything after the point. It does not round: `7 / 2` is 3. The đồng left over comes from `%`, the remainder of a division: 33333 × 3 is 99999, which is 1 short.

When one line has several operations, `*`, `/` and `%` go before `+` and `-`, and equals go from left to right. Parentheses change the order, just as they did at school.

## Two flats, one negative price

Each flat costs 1.5 billion đồng, and you buy two:

```java run
void main() {
    int price = 1_500_000_000;
    IO.println(price + price);
}
```

```output
-1294967296
```

The answer should be 3 billion, which is more than the 2.1 billion an `int` can hold. Once it passes its largest value, an `int` wraps around to its most negative one and keeps counting, like an old odometer rolling over. This is called overflow.

The worrying part is that Java says nothing, and the program carries on with the wrong number. If a number could get large, make it a `long` from the start.

## Your turn

Split a restaurant bill evenly and print what is left over. This time you read one of the numbers yourself.

## Check yourself

::::deep[You want 15% of 200,000 and write `15 / 100 * 200_000`. What do you get?]
0. Java works from the left, and `15 / 100` is a whole number division that already gives 0. Multiply first and divide last: `200_000 * 15 / 100` gives 30000.
::::

::::deep[What happens if the user enters 0 people?]
The program stops with `ArithmeticException: / by zero`, because a whole number cannot be divided by 0. The next lesson shows how to check before dividing.
::::

::::deep[`price` is an `int` equal to 1.5 billion. Why is `long total = price + price;` still negative?]
The right side is worked out first. Two `int`s add up to an `int`, so it has already overflowed before it is stored in the `long`. Make `price` itself a `long`.
::::

## When an interviewer asks

:::interview[What is 5 / 2 in Java, and how do you get 2.5?]{level=junior}
**It is 2, because dividing two whole numbers gives a whole number and the decimal part is dropped.**

If either side is a `double`, the decimal part is kept, for example `5.0 / 2`. With two `int` variables, write `(double) a / b`: the `(double)` turns `a` into a decimal number before the division. `(double) (a / b)` is too late, because the division inside the parentheses has already lost it.
:::
