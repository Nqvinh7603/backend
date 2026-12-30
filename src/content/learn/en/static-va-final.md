---
title: static and final
goal: Tell what belongs to the class from what belongs to each object, and lock what must not change.
minutes: 14
---

Your food stall wants its orders to number themselves: order 1, order 2, order 3. You add a field `count` to the class `Order` and add 1 for every order you create. You run it and every order is number 1, because each new object has a `count` of its own that starts again at 0.

## A static field is shared by all objects of a class

**A `static` field exists only once and is shared by all objects of the class.**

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

After two orders, memory looks like this:

```text
class Order    SHIP_FEE = 15000    count = 2      (one copy)

object #1      number = 1          total = 65000
object #2      number = 2          total = 95000
```

| Declaration | Meaning |
| --- | --- |
| `static int count` | Belongs to the class, so you reach it through the class name: `Order.count` |
| `final int number` | One per order, assigned only once, here in the constructor |
| `static final int SHIP_FEE` | One shared number that never changes, called a constant, named in capitals |

If the delivery fee goes up, you edit one line.

## A static method cannot use the fields of an object

**A `static` method is called on the class name, with no object, so it cannot read an object's fields.**

`Integer.parseInt("20")` is such a method: it needs no `new`. When beginners write their own `static` method, they often get this error:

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

There is no `this` inside the method, so the compiler cannot tell which order's `total` you mean. Remove `static` from the method, create an order `first` and call `first.printTotal()`.

Do not make the field `static` just to silence the error. The code compiles but gives wrong results, as with this customer name:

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

Both orders share one `customer` variable, "Minh", assigned later, has overwritten "Lan", and Java reports no error. Before typing `static`, ask whether each object needs its own value or they all share one.

## The static keyword in public static void main

**Before Java 25, `main` had to be `static` because no object exists yet when a program starts.**

That is why code from a few years ago has `public static void main(String[] args)`, which Java can call through the class name. Since Java 25, when `void main()` is not `static`, Java creates an object for you and calls `main` on it.

## A final variable cannot be reassigned, but its object can change

**`final` forbids reassigning the variable, but not changing the fields inside the object.**

Step through the lines and watch the money in the wallet change:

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

A variable of an object type holds only a reference, a value that says which object it is. `wallet` always refers to object `#1`, but the `balance` inside can still change. If `balance` must not change either, declare that field `final`.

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
