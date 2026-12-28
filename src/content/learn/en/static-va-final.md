---
title: static and final
goal: Tell what belongs to the class from what belongs to each object, and lock what must not change.
minutes: 14
---

Your food stall wants its orders to number themselves: order 1, order 2, order 3. It sounds like one field `count` in the class `Order`, plus 1 for every order you create. You run it and every order is number 1. Each new object has a `count` of its own that starts again at 0.

The counter has to live somewhere all orders can see.

## Notebooks and the board

In a classroom every pupil has a notebook, while the board is shared. The fields you have written so far are notebooks. Put `static` in front and the field becomes the board:

```java run
class Order {
    static final int SHIP_FEE = 15000;
    static int count = 0;

    final int number;
    final int total;

    Order(int foodPrice) {
        count = count + 1;
        number = count;
        total = foodPrice + SHIP_FEE;
    }
}

void main() {
    Order first = new Order(50000);
    Order second = new Order(80000);
    IO.println("Order " + first.number + ": " + first.total);
    IO.println("Order " + second.number + ": " + second.total);
    IO.println("Orders created: " + Order.count);
}
```

```output
Order 1: 65000
Order 2: 95000
Orders created: 2
```

`static int count` exists once and belongs to the class `Order`, so each order counts on from the one before. That is also why we reach it through the class name, `Order.count`. After two orders, memory looks like this:

```text
class Order    SHIP_FEE = 15000    count = 2      (one copy)

object #1      number = 1          total = 65000
object #2      number = 2          total = 95000
```

The other fields say `final`, which means they can be assigned only once. `number` is set in the constructor and stays, since nobody renumbers a printed order. `SHIP_FEE` is both `static` and `final`: one shared number that never changes. That is called a constant, and its name is written in capitals. If delivery goes up to 18,000 tomorrow, you edit one line.

## A static method does not know which order

Methods can be `static` as well, and you have already used one: `Integer.parseInt("20")` is called on the class name, without any `new`. Writing your own, it is easy to trip here:

```java fails
class Order {
    int total = 50000;

    static void printTotal() {
        IO.println(total);
    }
}

void main() {
    Order.printTotal();
}
```

```output
error: non-static variable total cannot be referenced from a static context
```

In `Order.printTotal()` there is a class name in front of the dot and no object, so inside the method there is no `this` either. Java has to ask: whose `total`? This method needs the data of one particular order, so take the word `static` off the method and call `first.printTotal()`.

Some people go the other way and make the field `static` to silence the error. It does compile, but look what happens to the customer names:

```java run
class Order {
    static String customer;

    Order(String name) {
        customer = name;
    }
}

void main() {
    Order first = new Order("Lan");
    Order second = new Order("Minh");
    IO.println(first.customer + ", " + second.customer);
}
```

```output
Minh, Minh
```

Lan's order has turned into Minh's. There is one board, and Minh's name was written last. Nothing warns you about this, so before typing `static`, ask whether each object needs its own value or they all share one.

## That long main line in older code

Open code from a few years ago and you will see `public static void main(String[] args)`. Now you can read the `static` in it. When a program has just started there are no objects at all, so before Java 25 `main` had to be `static` to be callable through the class name. Since Java 25, when `void main()` is not `static`, Java creates an object for you and calls `main` on it.

## How much final locks

The variable `wallet` below is `final`, and still the money in it changes. Step through:

```java trace
class Wallet {
    int balance;
}

void main() {
    final Wallet wallet = new Wallet();
    wallet.balance = 100;
    wallet.balance = 70;
    IO.println(wallet.balance);
}
```

```output
70
```

`wallet` leads to `#1` from start to finish. Remember the note with an address from the lesson on references: `final` forbids writing a different address on the note, but anyone who gets to the house can repaint it. For an object that never changes, the fields inside it must be `final` as well.

## Your turn

Give every order an increasing code that starts at `DH1001`. You decide which field is `static` and which is not.

## Check yourself

::::deep[After creating 100 `Order` objects, how many `count`s and how many `number`s exist?]
One `count` and 100 `number`s. `count` belongs to the class, while each object has its own `number`.
::::

::::deep[Why can a `static` method not use `this`?]
`this` is the object in front of the dot in a call. A `static` method belongs to the class and can be called when no object exists, so there is nothing for `this` to be.
::::

::::deep[Is `scores[0] = 9;` allowed after `final int[] scores = {5, 7};`?]
Yes. `final` only forbids assigning another array to `scores`. The slots inside the array can still change.
::::

## When an interviewer asks

:::interview[How does a static field differ from an ordinary one?]{level=junior}
**A `static` field belongs to the class and exists once; an ordinary field exists once per object.**

`static` suits constants and methods that work only from their parameters, like `Integer.parseInt`. On a server, many users share one running program. Keep one user's private data in a `static` field and another user may see it or overwrite it.
:::
