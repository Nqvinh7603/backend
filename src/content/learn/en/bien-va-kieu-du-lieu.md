---
title: Variables and types
goal: Make the computer remember a value, change it, and pick the right type for each kind of information.
minutes: 15
---

Lan starts the day with 200,000 đồng in her wallet. Lunch takes 45,000 and the coffee afterwards another 30,000. She wants to know what was left after lunch, and what is left now. To subtract a second time, the computer has to remember the first result, and `IO.println` only shows a number on the screen without storing it.

## Declare a variable and assign a value

The program below stores what is left after each subtraction. Step through it and watch the numbers next to the code change:

```java trace
void main() {
    int balance = 200_000;
    balance = balance - 45_000;
    int afterLunch = balance;
    balance = balance - 30_000;
    IO.println(balance);
    IO.println(afterLunch);
}
```

```output
125000
155000
```

`int balance = 200_000;` asks for a place in memory, names it `balance` and puts 200,000 in it. A named place like this is called a variable. The word `int` at the front says the place is for whole numbers. The underscore in `200_000` only makes the number easier to read; the computer ignores it.

The next line, `balance = balance - 45_000`, makes no sense if you read it as an equation. In Java, `=` is an instruction: work out the right side, then store the result in the variable on the left. That is called assigning. The computer takes 200,000, subtracts 45,000 and puts 155,000 in the same place. The 200,000 is gone, because a variable holds one value at a time. There is no `int` in front, because that would ask for another new variable.

Now look at `afterLunch`. It was assigned from `balance` while `balance` was 155,000. Later `balance` drops to 125,000 and `afterLunch` is still 155,000, because assigning only copies the number and the two variables are not linked.

## Use String, int, double and boolean

An expense tracker needs more than one number. An expense also has a name, a rating, and a note of whether you paid in cash:

```java run
void main() {
    String note = "Morning pho";
    int amount = 45_000;
    double rating = 4.5;
    boolean paidInCash = true;

    IO.println(note);
    IO.println(amount);
    IO.println(rating);
    IO.println(paidInCash);
}
```

```output
Morning pho
45000
4.5
true
```

The word before each name says what kind of information the variable holds. It is called the data type. A `String` is text and always sits in double quotes. A `double` is a decimal number. A `boolean` has only two possible values, `true` and `false`.

Variable names have no spaces. They start with a small letter, and every later word starts with a capital, as in `paidInCash`. Pick names that say what is inside.

In other people's code you will come across `var amount = 45_000;`. When it sees `var`, the compiler (the program that translates Java code for the computer) looks at the right side and works out that this is an `int`. From then on the type is settled and cannot change.

Price tags in Vietnam write forty-five thousand as 45.000, and plenty of beginners type it that way:

```java fails
void main() {
    int amount = 45.000;
}
```

```output
error: incompatible types: possible lossy conversion from double to int
```

In Java the point starts the decimal part, so `45.000` is forty-five point zero, a `double`. Going from `double` to `int` could lose what comes after the point, so Java reports an error instead of converting it for you. Write `45_000` or `45000`.

## Choose int, long or double by their limits

Memory is made of bits, and each bit is 0 or 1. Looking at a row of bits, you cannot tell whether it is a number or a few letters. The type tells the computer how many bits to take and how to read them. Knowing the type, the compiler can also stop things that make no sense, such as subtracting one `String` from another.

An `int` takes 32 bits. Those can be arranged in about 4.3 billion ways, and half of them are for negative numbers, so the largest `int` is roughly 2.1 billion. For anything larger there is `long`, with 64 bits, and you add an `L` to the number: `3_500_000_000L`.

A `double` takes 64 bits as well, but it can store many decimal numbers only approximately. Add two small ones:

```java run
void main() {
    IO.println(0.1 + 0.2);
}
```

```output
0.30000000000000004
```

Written in binary (using only the digits 0 and 1), 0.1 never ends, the way 1/3 becomes 0.333… and never ends. The computer has to cut it off somewhere and keep the nearest number it can. For a food rating the error does not matter. With money, those tiny errors add up and make the total wrong, so keep đồng in an `int` or a `long`. Stage 2 has a whole lesson on money.

## Your turn

Work out what a customer pays for an order: the goods plus delivery, minus a voucher. The code that reads the input is already there; the calculation and the printing are yours.

## Check yourself

::::deep[After `int a = 5;`, `int b = a;` and `a = 8;`, what is `b`?]
5. The second instruction copied the number 5 into `b`. Changing `a` later has no effect on `b`.
::::

::::deep[Why is `int price = "45000";` rejected, although there are only digits between the quotes?]
The quotes make it a `String`, a series of characters, not a number. The next lesson shows how to turn text into a number.
::::

::::deep[A flat costs 3.5 billion đồng. Why can an `int` not hold that?]
The 32 bits of an `int` only go up to 2,147,483,647. Use a `long` and write `3_500_000_000L`.
::::

## When an interviewer asks

:::interview[How do int, long and double differ, and how do you choose?]{level=junior}
**`int` and `long` hold exact whole numbers and differ in range; `double` holds decimal numbers, many of them only approximately.**

An `int` is enough for the number of items in a cart. If a number can pass 2.1 billion, such as total revenue in đồng, use `long`. Weights, temperatures and ratings suit `double`. Money does not, because tiny errors add up and make the total wrong.
:::
