---
title: Variables and types
goal: Make the computer remember a value, change it, and pick the right type for each kind of information.
minutes: 15
---

Lan starts the day with 200,000 đồng. Lunch takes 45,000 and the coffee afterwards another 30,000. To subtract a second time, the computer has to remember the first result, and `IO.println` only shows a number on the screen without storing it.

## Declare a variable and assign a value

**A variable is a named place in memory. `=` works out the right side, then stores the result in the variable on the left.**

Step through it and watch the numbers next to the code change:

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

| Line | What the computer does |
| --- | --- |
| `int balance = 200_000` | Sets aside a place for a whole number (`int`), names it `balance`, stores 200,000 in it |
| `balance = balance - 45_000` | Works out 155,000 and stores it in the same place, so the 200,000 is gone |
| `int afterLunch = balance` | Copies the number 155,000 into a new variable |
| `balance = balance - 30_000` | `balance` drops to 125,000, `afterLunch` is still 155,000 because the two are not linked |

A named place is called a variable, and storing a value in it is called assigning. The second line has no `int` in front, because that would ask for another new variable. The underscore in `200_000` only helps the reader; the computer ignores it.

## Use String, int, double and boolean

**The word before a variable's name is its data type. It says what kind of information the variable holds.**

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

| Type | What it holds |
| --- | --- |
| `String` | Text, always in double quotes |
| `int` | A whole number |
| `double` | A decimal number |
| `boolean` | `true` or `false` |

- Variable names have no spaces. They start with a small letter, and every later word starts with a capital: `paidInCash`. These lessons use English names, like most code at work.
- `var amount = 45_000;`: the compiler (the program that translates Java code for the computer) looks at the right side and works out that this is an `int`. From then on the type cannot change.

Price tags in Vietnam write forty-five thousand as 45.000, but Java does not accept that:

```java fails
void main() {
    int amount = 45.000;
}
```

```output
error: incompatible types: possible lossy conversion from double to int
```

In Java the point starts the decimal part, so `45.000` is forty-five point zero, a `double`. Converting it to `int` could lose what comes after the point, so Java reports an error. Write `45_000` or `45000`.

## Choose int, long or double by their limits

**Use `int` for whole numbers up to about 2.1 billion and `long` above that. Do not keep đồng in a `double`.**

| Type | Bits | Limit |
| --- | --- | --- |
| `int` | 32 | At most about 2.1 billion |
| `long` | 64 | For numbers an `int` cannot hold; add `L` at the end: `3_500_000_000L` |
| `double` | 64 | Many decimal numbers are stored only approximately |

Memory is made of bits, and each bit is 0 or 1. The type tells the computer how many bits to take and how to read them. Knowing the type, the compiler can also reject things that make no sense, such as subtracting one `String` from another.

```java run
void main() {
    IO.println(0.1 + 0.2);
}
```

```output
0.30000000000000004
```

In binary (using only the digits 0 and 1), 0.1 never ends, so the computer keeps the nearest number it can. The error does not matter for a food rating, but with money it adds up and makes the total wrong. Stage 2 has a whole lesson on money.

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
