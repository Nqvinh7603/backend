---
title: Classes and objects
goal: Keep data that belongs together, and the methods that use it, in one place.
minutes: 15
---

Your expense tracker has three arrays: notes, categories and amounts. Slot 2 in all three has to describe the same expense. Tonight you sort the amounts from largest to smallest and forget the other two. Open the tracker now and a cup of coffee costs 3,500,000 đồng, while the rent is 35,000.

Nothing complains, because to the computer these are three arrays that have nothing to do with each other. You need a way to store the note and the amount of one expense together.

## Declare a class and create objects with new

Think of the printed expense form in a small restaurant: it has a "note" box and an "amount" box, and you fill in one slip each time you spend money. In Java you write a form like that, then create each expense from it:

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

The part `class Expense { … }` is a class, which plays the role of the printed form. It describes what data an expense has, and creates no expense by itself.

Running `new Expense()` creates one actual expense from that description. It is called an object, and matches one slip. The program above says `new` twice, so it has two objects, one for the coffee and one for the book.

`note` and `amount` are fields, the variables inside each object. To read or set one, write the variable that holds the object, a dot, and the name of the field: read `coffee.amount` as "coffee's amount". Methods written inside the class are called the same way, so `coffee.describe()` returns the description of the coffee expense.

`Expense` is now a type like `int` or `String`, which means you can write `Expense[] expenses = {coffee, book};`. When you sort that array, each note stays with its own amount, so the coffee can no longer end up with the price of the rent.

Here the class shares a file with `main` to keep things short. Real projects usually give each class its own file, named after the class.

## Unset fields default to 0, false or null

The code below creates an expense but forgets to set `note`. The program still runs:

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

When `new` runs, the computer sets aside enough memory for all the fields and gives each a starting value: numbers are 0, a `boolean` is `false`, and text is `null`, meaning there is no string yet. So when the word `null` shows up on screen, look for a field nobody set. The next lesson shows how to require every value when the object is created.

## The this keyword is the object whose method is called

Lunch was 50,000, the taxi 80,000, and you tip the driver another 10,000. The method `addTip` is written once in the class, so when it runs, the computer has to know which expense to add to. Step through the lines and see. `#1` and `#2` are numbers this viewer gives to the objects, so you can tell which variable holds which object.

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

While `taxi.addTip(10000)` runs, the viewer shows an extra entry called `this`. It is the object in front of the dot, here `taxi`. There is one copy of the `addTip` code, but each object has an `amount` of its own, and `this` tells the computer whose `amount` to change. Lunch is still 50,000.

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

`Expense` is the name of the class, so the computer cannot tell which object you want to change. Here `non-static variable` means "a field that belongs to each object". Write `coffee.amount = 35000` and it works. The word `static` gets its own lesson later.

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
