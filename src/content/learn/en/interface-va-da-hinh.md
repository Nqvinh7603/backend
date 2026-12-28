---
title: Interfaces and polymorphism
goal: Add a new way of doing something without touching the code that uses it.
minutes: 18
---

The shop has two discounts: regulars get 10% off, new customers get a flat 20,000 đồng off. The checkout method has an `if` for each, and it works. Then a holiday brings a third kind, the next holiday a fourth, and every time you open the checkout method again. Once, while adding the newest discount, you break the one for regulars.

Checkout does not need to know what kind of discount it is. It only has to hand over a total and get back the amount to pay.

## One socket for every discount

A wall socket does not care whether you plug in a fan or a rice cooker; if the plug fits, there is power. In Java that socket is an `interface`:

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

`Discount` says one thing: anyone who wants to be a discount must have a method `apply` that takes a total and gives back an `int`. The line ends with `;` and has no body, because an interface says what is needed and leaves the how to others.

`PercentOff` and `AmountOff` write `implements Discount` to sign up, and each has its own version of `apply`. These are records; an ordinary class does it the same way. The parameter of `checkout` has the type `Discount`, so any object that has signed up can be passed in. For the next holiday you write one more class and leave `checkout` alone.

If you sign up and forget the method, the compiler reminds you:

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

It is a long sentence, but the end is enough: `apply(int)`, which `Discount` asks for, is missing.

Writing the method without `public` does not pass either:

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

A method declared this way in an interface is `public` even though you did not write it. The class that implements it may not hide it, so it has to be `public int apply`. The line `@Override` above the method is optional, but keep it: it tells the compiler that this method is there to fulfil the promise, so a misspelled name is caught at once.

## One call, two methods

`checkout` contains a single `discount.apply(total)`, yet the program has two `apply` methods. See how the choice is made. Step through and check what kind of object `this` is each time you enter `apply()`.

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

At compile time all that is known is that the variable has type `Discount`. The compiler checks that this type promises an `apply` method and lets it through. Only at run time does Java look at the actual object. Every object in memory records which class it belongs to, and Java follows that to the `apply` of that very class.

The choice cannot be made earlier, because the same line meets a `PercentOff` in the first round and an `AmountOff` in the second. In a real shop it also depends on the voucher code a customer types. This way of choosing is called dynamic dispatch. One call that each object answers in its own way is called polymorphism.

## Do not split too early

After this lesson it is tempting to create an interface for everything. While the shop has a single kind of discount, one class is enough, and an interface would only mean opening two files to read one thing. Wait for the second kind. By then you will also know what the two really have in common.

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
