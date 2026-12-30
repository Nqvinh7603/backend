---
title: Input and arithmetic
goal: Read what the user types, turn it into numbers, and calculate the right result.
minutes: 15
---

An sells peach tea at 25,000 đồng a glass. The first customer buys 3, the next buys 5, and each time An opens the code to change a number. By the tenth customer, An wants the program to ask for the price and the quantity.

## Read input with IO.readln and Integer.parseInt

**`IO.readln()` always gives back text, even when the user types nothing but digits. To calculate, turn the text into a number with `Integer.parseInt`.**

An types `Peach tea`, `25000` and `3`. The output box does not show what An types.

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

| Code | What happens |
| --- | --- |
| `IO.readln()` | Stops and waits; when An types a line and presses Enter, the program receives that line. What comes from outside is called input |
| `Integer.parseInt(…)` | Takes the text `"25000"` and gives back an `int`. If you need a `long`, there is `Long.parseLong(…)` |
| `price * quantity` | Multiplies two numbers |

The part inside the parentheses goes first, so `Integer.parseInt(IO.readln())` reads a line and then converts it.

When one side is a `String` (text), `+` joins the two sides into one piece of text. Java works from left to right, so use parentheses to make the addition happen first:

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

## Get a NumberFormatException when the input is not a number

**`parseInt` accepts only digits with nothing in between. A dot or a space stops the program with a `NumberFormatException`.**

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

The message repeats exactly what was typed. The compiler could not warn you, because it does not know what An is going to type. The error appears only while the program runs, and stage 2 teaches how to handle it.

## Divide whole numbers and get the remainder with %

**When Java divides two whole numbers it throws away everything after the point and does not round. `%` gives the remainder.**

Split 100,000 đồng evenly between three people. Step through and notice that the value of `text` has quotes and `total` does not:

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

| Calculation | Result in Java |
| --- | --- |
| `100000 / 3` | 33333, although the exact answer is 33,333.33… |
| `100000 % 3` | 1, because 33333 × 3 is 99999 |
| `7 / 2` | 3, although the exact answer is 3.5 |

`text` is six characters, each kept in memory as a code number; `1`, for example, is number 49. `parseInt` goes through the digits and works out the real number.

`*`, `/` and `%` go before `+` and `-`, and operations of the same rank go from left to right. Parentheses change the order.

## Avoid int overflow by using long

**An `int` can hold only up to about 2.1 billion. If a number could get large, as money can, make it a `long` from the start.**

A flat costs 1.5 billion đồng. This program works out the price of two:

```java run
void main() {
    int price = 1_500_000_000;
    IO.println(price + price);
}
```

```output
-1294967296
```

The answer should be 3 billion. When a result passes the largest value, an `int` goes back to its most negative value and keeps counting from there, which is called overflow. Java reports no error, and the program carries on with the wrong number.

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
