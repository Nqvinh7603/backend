---
title: Classes and objects
goal: Keep data that belongs together, and the methods that use it, in one place.
minutes: 15
---

Your expense tracker uses three arrays: notes, categories and amounts. Slot 2 in all three has to describe the same expense. You reorder the amounts, forget the other two, and now a cup of coffee costs as much as the rent. Nothing complains, because to the computer these are three unrelated arrays.

## In plain words

A **class** describes one kind of thing: what data it has and what it can do. An **object** is one actual thing made from that description.

A class is like a printed expense form with two empty boxes, "note" and "amount". Every form you fill in is an object. They all have the same two boxes, but what is written inside differs from form to form.

## Try it

```java run
class Expense {
    String note;
    int amount;

    String describe() {
        return note + ": " + amount + " đồng";
    }
}

void main() {
    Expense coffee = new Expense();
    coffee.note = "Coffee";
    coffee.amount = 35000;

    Expense book = new Expense();
    book.note = "Java book";
    book.amount = 120000;

    IO.println(coffee.describe());
    IO.println(book.describe());
}
```

```output
Coffee: 35000 đồng
Java book: 120000 đồng
```

| Code | Meaning |
| --- | --- |
| `class Expense { … }` | Describes a kind of thing called `Expense`. This part alone creates no expense. |
| `String note;` | A **field**: a variable that lives inside an object. Every object has its own. |
| `new Expense()` | Creates a new object. |
| `coffee.amount` | Read the dot as "'s": `coffee`'s `amount`. |
| `coffee.describe()` | Calls the method `describe` for the object `coffee`. |

`Expense` is now a type, just like `int` or `String`, so you can write `Expense[] expenses = {coffee, book};`. Swap two slots of that array and the note travels with its amount. The mix-up from the start of this lesson has nowhere to happen.

Here the class sits in the same file as `main` to keep things short. Real projects usually give each class its own file, named after the class.

## Inside the machine

On `new Expense()`, the computer sets aside enough memory for all the fields of an `Expense`. Fields you have not set get a starting value: numbers are 0, a `boolean` is `false`, and text is `null`, meaning there is no string yet.

Step through the lines to see two objects appear and change. `#1` and `#2` are numbers this viewer gives to the objects, so you can tell which variable leads to which object.

```java trace
class Expense {
    String note;
    int amount;

    void addTip(int tip) {
        amount = amount + tip;
    }
}

void main() {
    Expense lunch = new Expense();
    Expense taxi = new Expense();
    lunch.amount = 50000;
    taxi.amount = 80000;
    taxi.addTip(10000);
    IO.println(lunch.amount);
    IO.println(taxi.amount);
}
```

```output
50000
90000
```

While `taxi.addTip(10000)` runs, the viewer shows one extra entry called `this`. It is the object in front of the dot, here `taxi`.

The two objects have separate `amount` fields, but there is only one copy of the `addTip` code for the whole class. `this` tells the computer whose `amount` to add to in this call. That is why `lunch` stays the same.

## Common mistakes

**Using the class name to reach a field.** You write `Expense.amount` instead of `coffee.amount`:

```java fails
class Expense {
    String note;
    int amount;
}

void main() {
    Expense coffee = new Expense();
    Expense.amount = 35000;
}
```

```output
error: non-static variable amount cannot be referenced from a static context
```

`Expense` is only the blank form, so the computer cannot tell which filled-in form you mean. Here `non-static variable` means "a field that belongs to each object". Write `coffee.amount = 35000` instead. The word `static` gets its own lesson later.

**Forgetting to fill in a field.** The program still runs:

```java run
class Expense {
    String note;
    int amount;
}

void main() {
    Expense coffee = new Expense();
    coffee.amount = 35000;
    IO.println(coffee.note + ": " + coffee.amount + " đồng");
}
```

```output
null: 35000 đồng
```

When `null` shows up on screen, look for a field that was never set. The next lesson shows how to make the compiler insist on every value at creation time.

## Your turn

The class `Expense` already has three fields: note, unit price and quantity. Write the method `describe()` so that each expense can say what it is and how much it cost.

## Check yourself

::::deep[A program contains `class Expense { … }` but never uses `new`. How many expenses are there?]
None. A class is only a description. Each time `new` runs, one more object exists.
::::

::::deep[Why do `coffee.describe()` and `book.describe()` run the same code but give different results?]
In each call `this` is a different object. The method reads the `note` and `amount` of that object.
::::

::::deep[Why is `describe()` inside the class safer than a separate method that takes `note` and `amount`?]
A caller of the separate method could pass one expense's note with another's amount. The method inside the class takes both from the same object, so they cannot get mixed up.
::::

## When an interviewer asks

:::interview[What is the difference between a class and an object?]{level=junior}
**A class describes a kind of thing; an object is one actual thing created from it with `new`.**

The class says which fields and methods exist. Each object keeps its own values for the fields, while the method code is shared. There is one `Expense` class, and your tracker may hold hundreds of `Expense` objects.
:::
