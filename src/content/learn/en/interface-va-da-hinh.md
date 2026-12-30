---
title: Interfaces and polymorphism
goal: Add a new way of doing something without touching the code that uses it.
minutes: 18
---

The shop has two discounts: regulars get 10% off, new customers get a flat 20,000 đồng off. The checkout method has an `if` for each, so every new holiday discount means opening that method again. Once, while adding the newest discount, you break the one for regulars.

## Declare an interface and write classes that implement it

**Checkout only needs to know the interface `Discount`, so a new discount means a new class and no change to checkout.**

```java run
interface Discount {
    int apply(int total);
}

record PercentOff(int percent) implements Discount {
    @Override
    public int apply(int total) {
        return total - total * percent / 100;
    }
}

record AmountOff(int amount) implements Discount {
    @Override
    public int apply(int total) {
        if (amount > total) {
            return 0;
        }
        return total - amount;
    }
}

void checkout(int total, Discount discount) {
    IO.println("To pay: " + discount.apply(total));
}

void main() {
    checkout(300000, new PercentOff(10));
    checkout(300000, new AmountOff(20000));
}
```

```output
To pay: 270000
To pay: 280000
```

| In the code | Meaning |
| --- | --- |
| `interface Discount` | Declares the methods a class must have |
| `int apply(int total);` | The required method. It ends with `;` and has no body, because each class writes its own calculation |
| `implements Discount` | Commits to having every method of `Discount`. Records and ordinary classes do it the same way |
| The parameter `Discount discount` | Accepts an object of any class that implements `Discount` |

Forget the method `apply` and the compiler reports an error:

```java fails
interface Discount {
    int apply(int total);
}

record AmountOff(int amount) implements Discount {
}

void main() {
    Discount discount = new AmountOff(20000);
}
```

```output
error: AmountOff is not abstract and does not override abstract method apply(int) in Discount
```

You only need the end of this message: `AmountOff` is missing the method `apply(int)`, which `Discount` requires. Leaving out `public` is an error too:

```java fails
interface Discount {
    int apply(int total);
}

record AmountOff(int amount) implements Discount {
    int apply(int total) {
        return total - amount;
    }
}

void main() {
    Discount discount = new AmountOff(20000);
}
```

```output
attempting to assign weaker access privileges; was public
```

A method declared this way in an interface is `public` by default, and the class may not give it narrower access, so it has to be `public int apply`.

`@Override` is optional, but you should write it. It says that this method implements one declared in the interface, so a misspelled name is reported at once.

## Polymorphism: Java picks the method from the object at run time

**At run time, Java checks which class the actual object belongs to and calls the `apply` of that class.**

Step through and check what kind of object `this` is each time you enter `apply()`.

```java trace
interface Discount {
    int apply(int total);
}

record PercentOff(int percent) implements Discount {
    @Override
    public int apply(int total) {
        return total - total * percent / 100;
    }
}

record AmountOff(int amount) implements Discount {
    @Override
    public int apply(int total) {
        return total - amount;
    }
}

void main() {
    Discount[] discounts = {new PercentOff(10), new AmountOff(20000)};
    for (int i = 0; i < discounts.length; i++) {
        int price = discounts[i].apply(300000);
        IO.println(price);
    }
}
```

```output
270000
280000
```

| When | What Java knows | What Java does |
| --- | --- | --- |
| Compile time | The variable has type `Discount` | Checks that `Discount` declares `apply` |
| Run time | The actual object, because every object records its class | Calls the `apply` of that class |

Java cannot choose at compile time, because the same line meets a `PercentOff` in the first pass of the loop and an `AmountOff` in the second.

Choosing the method at run time is called dynamic dispatch. When the same call is carried out differently by each kind of object, that is called polymorphism.

## When to create an interface

**Create the interface when the second kind appears. While there is only one kind, one class is enough.**

An interface made too early makes readers open two files to understand one thing. Once the second kind exists, you also know which methods the two have in common.

## Your turn

Add a discount you often see in shopping apps: a percentage off, up to a maximum amount. The code that applies discounts already works and needs no change.

## Check yourself

::::deep[After `Discount d = new PercentOff(10);`, what happens if you call `d.percent()`, and why?]
It does not compile. The type of `d` is `Discount`, which only declares `apply`. The compiler does not consider what the actual object is.
::::

::::deep[Why can't the compiler pick the right `apply` in advance?]
A `Discount` variable can lead to objects of many classes, depending on data at run time. Only when the call happens is the object known.
::::

::::deep[Why does `checkout` stay the same when a new discount appears?]
It only calls the `apply` declared in `Discount` and names no class. A new class that implements `Discount` can be passed in and works.
::::

## When an interviewer asks

:::interview[What is an interface for?]{level=junior}
**An interface separates what has to be done from how it is done, so the caller does not depend on one particular class.**

Checkout only knows `Discount.apply`; whether it is a percentage or a fixed amount is up to each class. A new discount means a new class. At run time Java looks at the actual object to pick the method, which is polymorphism. Spring, the library you will learn in the web stage, uses interfaces like this in a great many places.
:::
