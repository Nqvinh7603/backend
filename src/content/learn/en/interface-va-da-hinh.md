---
title: Interfaces and polymorphism
goal: Add a new way of doing something without touching the code that uses it.
minutes: 18
---

The shop has two discounts: regulars get 10% off, new customers get a flat 20,000 đồng off. The checkout method has an `if` for each, and it works. Then a holiday brings a third kind, the next holiday a fourth, and every time you open the checkout method again. Once, while adding the newest discount, you break the one for regulars.

The checkout method does not need to know which kind of discount applies. It only has to pass in a total and get back the amount to pay.

## Declare an interface and write classes that implement it

In Java, an `interface` declares the methods a class must have. Here the interface is called `Discount`, and each kind of discount is a record that implements it:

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

`Discount` declares a single method: every kind of discount must have a method `apply` that takes a total and returns an `int`. The line ends with `;` and has no body, because an interface only says which methods are required, and each class writes its own calculation.

`PercentOff` and `AmountOff` write `implements Discount`, which commits them to having every method of `Discount`, and each has its own version of `apply`. These are records; an ordinary class does it the same way. The parameter of `checkout` has the type `Discount`, so you can pass in an object of any class that implements `Discount`. For the next holiday you write one more class and do not change `checkout`.

If you write `implements Discount` and forget the method `apply`, the compiler reports an error:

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

You only need the end of this message: `AmountOff` is missing the method `apply(int)`, which `Discount` requires.

Writing the method without `public` is an error too:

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

A method declared this way in an interface is `public` even though you did not write it. The class that implements it may not give it narrower access, so it has to be `public int apply`. The line `@Override` above the method is optional, but you should write it. It tells the compiler that this method implements one declared in the interface, so a misspelled name is reported at once.

## Polymorphism: Java picks the method from the object at run time

`checkout` contains a single `discount.apply(total)`, yet the program has two `apply` methods. The code below shows which one Java picks. Step through and check what kind of object `this` is each time you enter `apply()`.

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

At compile time all that is known is that the variable has type `Discount`. The compiler checks that `Discount` declares an `apply` method and accepts the call. Only at run time does Java look at the actual object. Every object in memory records which class it belongs to, and Java uses that to call the `apply` of that class.

Java cannot choose at compile time, because the same line meets a `PercentOff` in the first pass of the loop and an `AmountOff` in the second. In a real app it also depends on the voucher code a customer types. Choosing the method at run time is called dynamic dispatch. When the same call is carried out differently by each kind of object, that is called polymorphism.

## When to create an interface

You do not need an interface for every class. While the shop has a single kind of discount, one class is enough, and an interface would only make readers open two files to understand one thing. Create the interface when the second kind appears. By then you will also know which methods the two have in common.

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
