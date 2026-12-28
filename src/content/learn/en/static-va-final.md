---
title: static and final
goal: Tell what belongs to the class from what belongs to each object, and lock what must not change.
minutes: 14
---

Your food stall wants its orders to number themselves: order 1, order 2, order 3. You try adding a field `count` to the class `Order` and adding 1 for every order you create. You run it and every order is number 1, because each new object has a `count` of its own that starts again at 0.

To count correctly, all orders must share one counter. The keyword `static` does that.

## A static field is shared by all objects of a class

With the fields you have written so far, each object keeps its own copy. Put `static` in front and there is only one copy, shared by all objects of the class:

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

`static int count` belongs to the class `Order` and to no single order, so each order counts on from the one before. That is also why we reach it through the class name, `Order.count`. After two orders, memory looks like this:

```text
class Order    SHIP_FEE = 15000    count = 2      (one copy)

object #1      number = 1          total = 65000
object #2      number = 2          total = 95000
```

The other fields say `final`, which means they can be assigned only once. `number` and `total` are set in the constructor and stay the same, so nobody can change the number of an existing order. `SHIP_FEE` is both `static` and `final`: one shared number that never changes. That is called a constant, and its name is written in capitals. If the delivery fee goes up to 18,000, you edit one line.

## A static method cannot use the fields of an object

Methods can be `static` as well, and you have already used one: `Integer.parseInt("20")` is called on the class name, without any `new`. When beginners write their own `static` method, they often get this error:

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

In `Order.printTotal()` there is a class name in front of the dot and no object, so inside the method there is no `this` either. The compiler cannot tell which order's `total` you mean, so it reports an error. This method needs the data of one particular order, so remove `static` from the method, create an order `first` and call `first.printTotal()`.

Some people fix it differently: they make the field `static` so the error goes away. The code compiles but gives wrong results. Here is an example with the customer name:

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

Lan's order prints Minh's name too. Both orders share one `customer` variable, and "Minh", assigned later, has overwritten "Lan". Java reports no error here, so before typing `static`, ask whether each object needs its own value or they all share one.

## The static keyword in public static void main

Open code from a few years ago and you will see `public static void main(String[] args)`. When a program has just started there is no object of the class yet, so before Java 25 `main` had to be `static` to be callable through the class name. Since Java 25, when `void main()` is not `static`, Java creates an object for you and calls `main` on it.

## A final variable cannot be reassigned, but its object can change

The variable `wallet` below is `final`, and still the money in it changes. Step through the lines to see:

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

From start to finish, `wallet` refers to object `#1`. As in the lesson on references, a variable of an object type holds only a reference, a value that says which object it is. `final` forbids assigning a different reference to `wallet`, but the fields inside the object can still change. If `balance` must not change either, declare that field `final`.

## Your turn

Give every order an increasing code that starts at `DH1001`. You decide which field is `static` and which is not.

## Check yourself

::::deep[After creating 100 `Order` objects, how many `count`s and how many `number`s exist?]
One `count` and 100 `number`s. `count` belongs to the class, while each object has its own `number`.
::::

::::deep[Why can a `static` method not use `this`?]
`this` is the object in front of the dot in a call. A `static` method belongs to the class and can be called when no object exists, so there is no object for `this` to refer to.
::::

::::deep[Is `scores[0] = 9;` allowed after `final int[] scores = {5, 7};`?]
Yes. `final` only forbids assigning another array to `scores`. The slots inside the array can still change.
::::

## When an interviewer asks

:::interview[How does a static field differ from an ordinary one?]{level=junior}
**A `static` field belongs to the class and exists once; an ordinary field exists once per object.**

`static` suits constants and methods that work only from their parameters, like `Integer.parseInt`. On a server, one program serves many users at once. If you keep one user's private data in a `static` field, another user may see it or overwrite it.
:::
