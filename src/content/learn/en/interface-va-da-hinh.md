---
title: Interfaces and polymorphism
goal: Add a new way of doing something without touching the code that uses it.
minutes: 18
---

Your shop has two discounts: regulars get 10% off, and new customers get 20,000 đồng off. You write an `if` for each inside the checkout method. Every holiday brings another discount, and each time you have to open up a checkout method that was working fine.

## In plain words

An **interface** is a promise: it lists the methods a class agrees to have, without saying how they work inside.

It is like a wall socket. A fan, a rice cooker or a phone charger all work as long as the plug fits. The socket does not need to know what the machine is, and buying a new one does not mean opening up the wall.

**Polymorphism** is what you get from that: one and the same call, with each object doing it in its own way.

## Try it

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

- `int apply(int total);` in the interface ends with a semicolon and has no body. That is the promise.
- `implements Discount`: this record takes on the promise, so it must have an `apply` method. An ordinary class can use `implements` in the same way.
- `@Override` states "this method is here to keep that promise". Misspell its name and the compiler tells you.
- `Discount discount` in `checkout`: accepts an object of any class that `implements Discount`.

If the next holiday needs a different discount, you write one more class. Not a letter of `checkout` changes.

## Inside the machine

`checkout` contains a single `discount.apply(total)`, yet there are two `apply` methods. Which one runs, and when is that decided? Step through, and watch `this` inside `apply()` and what kind of object it is.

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

Two things happen at two different times:

1. **At compile time**, only the type of the variable counts, which is `Discount`. The compiler checks that this type promises an `apply` method.
2. **At run time**, the actual object counts. Every object in memory records which class it belongs to. Java follows that to the `apply` of that very class.

Choosing the method by the actual object at run time is called **dynamic dispatch**. It has to wait until then because the same line above meets a `PercentOff` in the first round and an `AmountOff` in the second. In a real shop it also depends on the voucher code a customer types.

## Common mistakes

**Making the promise and not keeping it.** You write `implements` but leave the method out:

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

Read the last part: `apply(int)`, which `Discount` asks for, is missing.

**Forgetting `public`.**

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

A method declared this way in an interface is `public` even though you did not write it. The class that keeps the promise may not hide it, so write `public int apply`.

**Creating an interface for everything.** If there is only one way to do something and no second one in sight, a class is enough. Pull out an interface when the second way arrives.

## Your turn

Add a discount you often see in shopping apps: a percentage off, up to a maximum amount. The code that applies discounts already works and needs no change.

## Check yourself

::::deep[After `Discount d = new PercentOff(10);`, what happens if you call `d.percent()`, and why?]
It does not compile. The type of `d` is `Discount`, which only promises `apply`. The compiler does not consider what the actual object is.
::::

::::deep[Why can't the compiler pick the right `apply` in advance?]
A `Discount` variable can lead to objects of many classes, depending on data at run time. Only when the call happens is the object known.
::::

::::deep[Why does `checkout` stay the same when a new discount appears?]
It relies only on the promised `apply` and names no class. A new class that keeps the promise can be passed in and works.
::::

## When an interviewer asks

:::interview[What is an interface for?]{level=junior}
**An interface separates what has to be done from how it is done, so the caller does not depend on one particular class.**

Checkout only knows `Discount.apply`; whether it is a percentage or a fixed amount is up to each class. A new discount means a new class. At run time Java looks at the actual object to pick the method, which is polymorphism. Spring, the library you will learn in the web stage, uses interfaces like this in a great many places.
:::
