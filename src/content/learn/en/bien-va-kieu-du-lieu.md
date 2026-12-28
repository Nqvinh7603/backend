---
title: Variables and types
goal: Make the computer remember a value, change it, and pick the right type for each kind of information.
minutes: 15
---

You have 200,000 đồng in your wallet. Lunch costs 45,000, then a coffee costs 30,000. To know what is left after each one, the computer has to remember the remaining amount. `IO.println` only prints; it remembers nothing.

## In plain words

A **variable** is a named place in memory that holds a value so you can use it again. A **data type** says what kind of value goes there: a whole number, a decimal number or text.

A variable is like a labelled box: you find it by its label and can change what is inside. It holds one value; put a new one in and the old one is gone.

## Try it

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

Read `int amount = 45_000;` from the left: the type `int`, the name `amount`, then its first value. The underscore only makes the number easier to read. When printing, `amount` has no quotes, so you get the value inside the variable.

| Type | What it holds | Example |
| --- | --- | --- |
| `int` | Whole numbers from about minus 2.1 billion to 2.1 billion | `45_000` |
| `long` | Much larger whole numbers; add an `L` when it does not fit in an `int` | `3_500_000_000L` |
| `double` | Decimal numbers, written with a point | `4.5` |
| `boolean` | True or false | `true`, `false` |
| `String` | Text in double quotes | `"Morning pho"` |

A variable name has no spaces and starts with a small letter; every later word starts with a capital: `paidInCash`. Choose names that say what is inside.

You will also meet `var amount = 45_000;`: the compiler works out the type from the right side, and that type can never change afterwards.

## Inside the machine

Memory holds nothing but **bits**, and each bit is 0 or 1. The same bits could be a number or a few letters. The type settles two questions:

- **How many bits are used, and how are they read?** An `int` uses 32 bits, a `long` and a `double` use 64. 32 bits make only about 4.3 billion different patterns, shared between negative and positive numbers, so an `int` stops at about 2.1 billion.
- **What can be done with the value?** You can subtract one `int` from another, but not one `String` from another. Knowing the types, the compiler stops meaningless operations before the program runs.

The `=` sign is not the one from maths either. It does not say "both sides are equal"; it means **assign**: work out the right side first, then store the result in the variable on the left. Step through the lines to see it.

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

- In maths, `balance = balance - 45_000` makes no sense. In Java it means: take the old number, subtract 45,000, and store the new number in the same place. There is no `int` on that line, because a type at the start would mean creating another variable.
- `afterLunch` is still 155000 although `balance` changed later. The assignment copied the number at that moment; it did not tie the two variables together.

## Common mistakes

**Writing thousands with a point.** In Vietnam 45.000 on a price tag means forty-five thousand. In Java the point starts the decimal part, so `45.000` is 45:

```java fails
void main() {
    int amount = 45.000;
}
```

```output
error: incompatible types: possible lossy conversion from double to int
```

Going from `double` to `int` could lose the decimal part, so Java will not do it for you. Write `45_000`.

**Trusting `double` to be exact.**

```java run
void main() {
    IO.println(0.1 + 0.2);
}
```

```output
0.30000000000000004
```

Written in bits, 0.1 never ends, just as 1/3 = 0.333… never ends, so the computer keeps the closest number it can. That is why `double` is wrong for money: use `int` or `long` for đồng. Stage 2 has a lesson about money.

## Your turn

Work out what a customer pays for an order: the goods plus delivery, minus a voucher. The code that reads the input is already there.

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

An `int` is enough for the number of items in a cart. If a number can pass 2.1 billion, such as total revenue in đồng, use `long`. Weights, temperatures and ratings suit `double`. Money does not, because tiny errors add up until the books no longer balance.
:::
