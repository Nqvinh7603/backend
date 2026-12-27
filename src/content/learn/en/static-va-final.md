---
title: static and final
goal: Tell what belongs to the class from what belongs to each object, and lock what must not change.
minutes: 14
---

Your food stall numbers its orders 1, 2, 3. You add a field `count` to the class `Order` and add 1 whenever an order is created. Every order ends up as number 1, because each new object has its own `count` that starts at 0.

## In plain words

**`static`** means "belongs to the class, not to any one object". A `static` field exists as **a single copy** that all objects look at.

Picture a classroom: every pupil has a notebook, and the whole class shares one board. An ordinary field is the notebook. A `static` field is the board: whatever anyone writes on it, everyone sees.

**`final`** means "assigned only once". After that it cannot be assigned again.

## Try it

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

- `static int count`: a single copy, so each new order counts on from the one before.
- `Order.count`: reached through the **class name**, because it belongs to no particular order.
- `final int number`: set in the constructor, then never changed.
- `static final int SHIP_FEE`: a **constant**, written in capitals. If the delivery fee changes, you edit this one line.

Methods can be `static` too. You have used one already: `Integer.parseInt("20")` is called on the class name `Integer`, without any `new`.

## Inside the machine

After two orders, memory looks like this:

```text
class Order    SHIP_FEE = 15000    count = 2      (one copy)

object #1      number = 1          total = 65000
object #2      number = 2          total = 95000
```

A `static` field is there from the first time the class is used, before any object is needed. An ordinary field appears only when `new` creates an object, one per object.

This explains why older code says `public static void main(String[] args)`. When a program starts, there are no objects at all. Before Java 25, `main` had to be `static` so that it could be called right away through the class name. Since Java 25, when `void main()` is not `static`, Java creates an object for you and calls `main` on it.

And what does `final` lock? It locks the **variable**, not the object it leads to. Step through: `wallet` leads to `#1` from start to finish, yet the inside of `#1` still changes.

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

Remember the note with an address from the lesson on references: `final` stops you writing a different address on the note, but the house can still be repainted. For an object that never changes, the fields **inside** it must be `final` as well.

## Common mistakes

**A `static` method that uses an object's field.**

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

`Order.printTotal()` is called on the class name, so there is no `this` inside the method. Java cannot tell whose `total` you mean. If a method needs one object's data, remove the word `static`.

**Making the field `static` to silence that error.** It compiles, and then goes wrong in a way that is harder to see:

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

The second order's customer overwrote the first one's, because there is only one copy. Before you write `static`, ask: does each object have its own value, or do they all share one?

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
