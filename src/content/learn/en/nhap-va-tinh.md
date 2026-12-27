---
title: Input and arithmetic
goal: Read what the user types, turn it into numbers, and calculate the right result.
minutes: 15
---

So far your programs only know the numbers written in the code. For a different bill you would have to edit the code. A program people can really use has to ask them, then work with what they type.

## In plain words

**Input** is data a program receives from outside, here a line typed by the user. It always arrives as text. Before you can add or multiply, you have to turn that text into a number.

It is like a phone number on a piece of paper: a row of digits, not an amount anybody would add up.

## Try it

The user types `Peach tea`, `25000` and `3`, one after the other. The output box shows only what the program prints.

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

- `IO.readln()` waits until the user has typed a line and pressed Enter, then hands you that line as a `String`.
- `Integer.parseInt(…)` takes text and gives back an `int`. The part inside the parentheses happens first: a line is read, then converted. For a `long`, use `Long.parseLong(…)`.
- `+` between two numbers adds. With a `String` on either side it **joins** the two into one text.

| Operator | Meaning | Example | Result |
| --- | --- | --- | --- |
| `+` `-` `*` | Add, subtract, multiply | `7 * 2` | `14` |
| `/` | Divide; between two whole numbers the decimal part is dropped | `7 / 2` | `3` |
| `%` | The remainder of a division | `7 % 2` | `1` |

`*`, `/` and `%` are done before `+` and `-`. Operators of the same rank go from left to right. Use parentheses to change the order.

## Inside the machine

Split 100,000 đồng between 3 people. The user types `100000`. Step through the lines and notice that `text` has quotes and `total` does not.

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

- `text` is six characters. In memory every character has its own code number; the character `1`, for example, is number 49. `parseInt` goes through the digits and works out the actual number.
- An `int` has no room for a decimal part. So `/` between two whole numbers throws that part away; it **does not round**. The remainder comes from `%`: 33333 × 3 + 1 = 100000.

Going past the limits of an `int` gives a strange result. Two flats at 1.5 billion đồng each:

```java run
void main() {
    int price = 1_500_000_000;
    IO.println(price + price);
}
```

```output
-1294967296
```

The right answer is 3 billion, but that does not fit. After its largest value, an `int` wraps around to its most negative one, like an old car odometer rolling over. This is called **overflow**, and Java does not warn you about it. If a number can get large, use `long` from the start.

## Common mistakes

**Joining when you meant to add.** Java works from left to right:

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

In the first line, `"Total: "` is joined with 2 to make text, and that text is joined with 3. Add parentheses so the addition happens first.

**The user types something that is not a number.** Here they typed `45.000`:

```java fails stdin="45.000"
void main() {
    int amount = Integer.parseInt(IO.readln());
    IO.println(amount);
}
```

```output
java.lang.NumberFormatException: For input string: "45.000"
```

The compiler cannot know what a user is going to type. So this error appears only while the program is running, and the program stops at that line. `parseInt` refuses points and spaces. Stage 2 shows how to handle errors like this.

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
