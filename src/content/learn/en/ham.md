---
title: Methods
goal: Give a piece of code a name, pass data in and get a result out.
minutes: 15
---

The `if` that works out a parking fee sits in three places in your program: the quote, the ticket and the daily total. The price goes up, you change two of them and miss the third. Now the ticket says one price and the books say another.

## In plain words

A **method** is a piece of code with a name. You write it once, then call it by name wherever you need it. Many languages call the same thing a **function**.

A method is like a juice stand. You hand over oranges and get a glass of juice back. You do not need to know how the juicer works, only what goes in and what comes out.

## Try it

```java run
int parkingFee(int hours) {
    if (hours <= 2) {
        return 5_000;
    }
    if (hours <= 6) {
        return 10_000;
    }
    return 20_000;
}

void printTicket(String plate, int hours) {
    IO.println(plate + ": " + parkingFee(hours) + " đồng");
}

void main() {
    printTicket("59-X1 123.45", 1);
    printTicket("51-F1 678.90", 4);
}
```

```output
59-X1 123.45: 5000 đồng
51-F1 678.90: 10000 đồng
```

Methods sit next to `main` in the same file. Before or after `main` makes no difference. Read `int parkingFee(int hours)` from left to right:

| Part | Meaning |
| --- | --- |
| `int` at the front | The method gives back a whole number |
| `parkingFee` | Its name, which says what it does |
| `(int hours)` | A **parameter**: something the method needs to be given |
| `return 5_000;` | Hand 5000 back to the caller, and end the method right here |

Because `return` ends the method, a one-hour stay never reaches the two `return`s below. That is why no `else` is needed here.

`printTicket` has two parameters, separated by a comma. It prints but hands nothing back, so its return type is `void`, meaning "gives back nothing".

Now you can read the line you have been copying since the first lesson. `void main()` is a method called `main` that takes nothing and gives back nothing. Only one thing makes it special: when your program starts, Java calls the method with this name.

## Inside the machine

Each time a method is called, the machine opens **a separate compartment of memory** for its parameters and variables. When the method ends, that compartment is thrown away. The compartments are stacked on top of each other, so this area of memory is called the **stack**.

Step through the lines. Watch the `addTip()` compartment appear and disappear, and keep an eye on the two variables called `bill`.

```java trace
int addTip(int bill) {
    int tip = 5_000;
    bill = bill + tip;
    return bill;
}

void main() {
    int bill = 40_000;
    int total = addTip(bill);
    IO.println("bill = " + bill);
    IO.println("total = " + total);
}
```

```output
bill = 40000
total = 45000
```

- On the call `addTip(bill)`, the number 40000 is **copied** into the new compartment. `main` waits on that line.
- The `bill` inside `addTip` is a different variable that happens to share the name. It becomes 45000 while the `bill` in `main` stays 40000.
- At `return`, the number 45000 goes back to the caller and the whole compartment is discarded, `tip` included.

The part of a program that can see a variable is called the variable's **scope**. A variable created in a method is visible only there. That is why you can name things freely in one method without breaking another.

## Common mistakes

**Calling a method and dropping the result.**

```java run
int addTip(int bill) {
    return bill + 5_000;
}

void main() {
    int bill = 40_000;
    addTip(bill);
    IO.println(bill);
}
```

```output
40000
```

The method did work out 45000, but nobody kept it. When a method returns something, store it, as in `int total = addTip(bill);`, or use it right away.

**A case that returns nothing.**

```java fails
int parkingFee(int hours) {
    if (hours <= 2) {
        return 5_000;
    }
}

void main() {
    IO.println(parkingFee(1));
}
```

```output
error: missing return statement
```

You promised an `int`. If `hours` is 4, the method runs to its end with nothing to give back, so the compiler refuses. Every path through the method has to end with a `return`.

## Your turn

Write a method that works out a delivery fee from the distance and the value of the order. Reading and printing are already there; you write only the method body.

## Check yourself

::::deep[Why move the fee calculation into a method when the program also works with everything in `main`?]
The calculation now lives in one place, so a price change is one edit. The name explains the code: `parkingFee(hours)` reads like a sentence. And when you suspect a method, you can try it on its own.
::::

::::deep[What happens if `main` prints the variable `tip` that was created in `addTip`?]
It does not compile: `cannot find symbol`. `tip` lives in the compartment of `addTip`, where `main` cannot see it. If you need a value outside, the method has to `return` it.
::::

::::deep[If a method is called three times, do its variables remember their values from the previous call?]
No. Every call gets a new compartment and creates its variables again. The previous compartment was discarded when that call ended.
::::

## When an interviewer asks

:::interview[What happens in memory when a method is called?]{level=junior}
**A new compartment (a stack frame) is placed on the stack. It holds the parameters and variables of that call, and it is removed when the method ends.**

The values passed in are copied into the new compartment, so reassigning a parameter does not change the caller's variable. Since every call takes a compartment, a method that keeps calling itself without stopping fills the stack, and the program stops with a `StackOverflowError`.
:::
