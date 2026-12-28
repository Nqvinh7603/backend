---
title: Constructors and this
goal: Create objects that are complete from the start, and know who "this" is.
minutes: 12
---

One line in the tracker says `null: 35000 đồng`. Somebody created an expense, forgot to set `note`, and nothing reminded them. With 40 expenses a month and two or three lines to fill in for each, it will happen again.

It would be better if an incomplete expense could not be created at all. Libraries work that way: until you give your name and year of birth, the librarian prints nothing, so a card with a blank name never exists.

## No details, no object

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

The part `Expense(String note, int amount) { … }` is a constructor. The computer runs it every time somebody writes `new Expense(…)`. It looks like a method, but its name must be the name of the class, and there is no return type in front, not even `void`.

The two values in the parentheses after `new` go into the two parameters, in that order. Then `this.note = note` takes the parameter `note` on the right and stores it in the object's field `note` on the left. `this` means "this very object", the slip being filled in.

Each expense now fits on one line. If somebody still writes it the way we did last time:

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

It is refused at compile time, which is what we wanted. The last two lines tell you enough: the constructor needs a string and a number, and you gave it nothing. `Main.Expense` is still your class `Expense`; the `Main` part comes from the file name `Main.java`.

Then why did `new Expense()` work in the last lesson? When a class has no constructor, Java adds an empty one without parameters. As soon as you write your own, Java stops adding it.

## Three jobs in one line

Step through and watch object `#1`. It appears empty, then its fields are filled one by one.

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

For the single line `new Expense("Coffee", 35000)` the computer does this, in order:

1. Set aside memory for the object, with its fields at their starting values, `null` and 0.
2. Run the constructor, with `this` being that new object.
3. Hand the finished object to the variable on the left of `=`.

## Drop "this" and the slip stays blank

The `this.` looks a bit redundant. Try leaving it out:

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

No error, just an empty expense. Inside the constructor two things are called `note`, the parameter and the field. A plain `note` means the parameter, the nearer of the two. So `note = note` assigns the parameter to itself, and nobody touches the field.

`describe()` in the last lesson did not need `this.` because only one thing in it was called `note`. Constructor parameters are usually named after the fields they fill, to make them easy to read, so this is where you will type `this.` a lot.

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
