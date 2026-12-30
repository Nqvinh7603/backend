---
title: Classes and objects
goal: Keep data that belongs together, and the methods that use it, in one place.
minutes: 15
---

Your expense tracker has three arrays: notes, categories and amounts. Tonight you sort the amounts from largest to smallest and forget the other two, so a cup of coffee now costs 3,500,000 đồng and the rent is 35,000. You need a way to store the note and the amount of one expense together.

## Declare a class and create objects with new

**A class describes what an expense consists of. Only running `new` creates an actual expense.**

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

| Name | In the code | Meaning |
| --- | --- | --- |
| Class | `class Expense { … }` | The description; it creates no expense by itself |
| Object | `new Expense()` | One actual expense. The program says `new` twice, so there are two objects |
| Field | `coffee.amount` | A variable inside the object, read as "coffee's amount" |
| Method in the class | `coffee.describe()` | Called with a dot; returns the description of the coffee expense |

`Expense` is now a type like `int` or `String`, so you can write `Expense[] expenses = {coffee, book};`. When you sort that array, each note stays with its own amount.

Here the class shares a file with `main` to keep things short. Real projects usually give each class its own file, named after the class.

## Unset fields default to 0, false or null

**If you forget to set a field, the program still runs and the field has a default value.**

This code forgets to set `note`:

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

| Type of the field | Value right after `new` |
| --- | --- |
| Number | 0 |
| `boolean` | `false` |
| Text | `null`, meaning there is no string yet |

When the word `null` shows up on screen, look for a field nobody set. The next lesson shows how to require every value when the object is created.

## The this keyword is the object whose method is called

**`this` is the object in front of the dot in a call. It tells the computer whose field to change.**

Lunch was 50,000, the taxi 80,000, and you tip the driver another 10,000. Step through the lines and see. `#1` and `#2` are numbers this viewer gives to the objects.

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

There is one copy of the `addTip` code, but each object has an `amount` of its own. While `taxi.addTip(10000)` runs, `this` is `taxi`, so only the taxi's `amount` goes up and lunch is still 50,000.

Because each object has its own fields, you cannot set a field through the class name:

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

`Expense` is the name of the class, so the computer cannot tell which object you mean. Here `non-static variable` means "a field that belongs to each object". Write `coffee.amount = 35000` and it works. The word `static` gets its own lesson later.

## Your turn

The class `Expense` already has three fields: note, unit price and quantity. Write the method `describe()` so that it returns the note and the total cost of the expense.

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
**A class describes a kind of data; an object is one actual instance created from it with `new`.**

The class says which fields and methods exist. Each object keeps its own values for the fields, while the method code is shared. There is one `Expense` class, and your tracker may hold hundreds of `Expense` objects.
:::
