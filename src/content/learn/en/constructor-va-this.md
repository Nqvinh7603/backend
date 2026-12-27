---
title: Constructors and this
goal: Create objects that are complete from the start, and know who "this" is.
minutes: 12
---

In the last lesson, one forgotten `note` put `null: 35000 đồng` on the screen. Each expense takes a few lines to fill in, and nobody tells you when you miss one. You want the computer to refuse an expense that is missing data.

## In plain words

A **constructor** is the code that runs as soon as `new` creates an object, to fill in its first values. Whatever the constructor asks for, anyone who writes `new` has to supply.

It works like getting a library card: the librarian asks for your name and year of birth before printing it. No details, no card, so a card with a blank name never exists.

`this` means "this very object": the one the code is working on right now.

## Try it

```java run
class Expense {
    String note;
    int amount;

    Expense(String note, int amount) {
        this.note = note;
        this.amount = amount;
    }
}

void main() {
    Expense coffee = new Expense("Coffee", 35000);
    Expense book = new Expense("Java book", 120000);
    IO.println(coffee.note + ": " + coffee.amount);
    IO.println(book.note + ": " + book.amount);
}
```

```output
Coffee: 35000
Java book: 120000
```

- `Expense(String note, int amount)` is the constructor. It has exactly the name of the class and no return type, not even `void`.
- `new Expense("Coffee", 35000)` puts two values into the two parameters, in that order.
- `this.note = note`: on the left is the object's field `note`, on the right the parameter `note` that just came in.

## Inside the machine

The single line `new Expense("Coffee", 35000)` does three things, in this order:

1. Set aside memory for the object, with its fields at their starting values, `null` and 0.
2. Run the constructor, with `this` being that new object.
3. Hand the finished object to the variable on the left of `=`.

Step through and watch object `#1`: it starts out empty, then its fields are filled one by one.

```java trace
class Expense {
    String note;
    int amount;

    Expense(String note, int amount) {
        this.note = note;
        this.amount = amount;
    }
}

void main() {
    Expense coffee = new Expense("Coffee", 35000);
    IO.println(coffee.note + ": " + coffee.amount);
}
```

```output
Coffee: 35000
```

So why did `new Expense()` work in the last lesson, when you had not written a constructor? If a class has none, Java adds an empty one with no parameters. As soon as you write your own, Java stops adding it.

## Common mistakes

**Still calling `new Expense()` the old way.**

```java fails
class Expense {
    String note;
    int amount;

    Expense(String note, int amount) {
        this.note = note;
        this.amount = amount;
    }
}

void main() {
    Expense coffee = new Expense();
}
```

```output
error: constructor Expense in class Main.Expense cannot be applied to given types;
required: String,int
found:    no arguments
```

`Main.Expense` is still your class `Expense`; `Main` comes from the file name `Main.java`. The last two lines hold the news: the constructor needs a string and a number, and you gave it nothing. This is exactly the refusal you wished for at the start.

**Leaving out `this.`** The code compiles, but the object stays empty:

```java run
class Expense {
    String note;
    int amount;

    Expense(String note, int amount) {
        note = note;
        amount = amount;
    }
}

void main() {
    Expense coffee = new Expense("Coffee", 35000);
    IO.println(coffee.note + ": " + coffee.amount);
}
```

```output
null: 0
```

Inside the constructor two things are called `note`: the parameter and the field. A plain `note` means the parameter. So `note = note` assigns the parameter to itself and nobody touches the field. Put `this.` on the left of `=` to name the field.

`describe()` in the last lesson did not need `this.` because only one thing in it was called `note`.

## Your turn

Write the constructor of a library card. It receives a name, an age and the year the card is issued, then works out how many books may be borrowed and when the card expires.

## Check yourself

::::deep[Why ask for `note` and `amount` in the constructor instead of setting them afterwards?]
Values you set afterwards can be forgotten without any warning. When the constructor asks for them, leaving one out does not compile.
::::

::::deep[A class has 3 fields but its constructor sets only 2. What about the third?]
It keeps its starting value: 0, `false` or `null`, depending on the type. Nothing warns you, so reread the constructor whenever you add a field.
::::

::::deep[Is `this` always the same object throughout a program?]
No. It depends on the call: the object being created by `new`, or the object in front of the dot when a method is called.
::::

## When an interviewer asks

:::interview[How is a constructor different from an ordinary method?]{level=junior}
**A constructor runs once, when `new` creates the object; it has the class's name and no return type.**

Its job is to leave the object ready to use. An ordinary method can be called any number of times once the object exists. If you write no constructor, Java adds one without parameters.
:::
