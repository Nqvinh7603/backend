---
title: Constructors and this
goal: Create objects that are complete from the start, and know who "this" is.
minutes: 12
---

One line in the tracker says `null: 35000 đồng`. Somebody created an expense, forgot to set `note`, and Java gave no error. With 40 expenses a month and two or three lines to fill in for each, it will happen again.

It would be better if an incomplete expense could not be created at all. A library does the same with its cards: you must give your name and year of birth before the librarian prints one, so no card has a blank name. In Java, this is the job of a constructor.

## Write a constructor that requires all the data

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

The two values in the parentheses after `new` go into the two parameters, in that order. Then `this.note = note` takes the parameter `note` on the right and stores it in the object's field `note` on the left. `this` means "this very object", the one being created.

Each expense now fits on one line. If somebody still writes `new Expense()` as in the last lesson:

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

The compiler reports an error before the program runs, which is what we wanted. The last two lines give the reason: `required` says the constructor needs a string and a number, and `found` says you passed nothing. `Main.Expense` is still your class `Expense`; the `Main` part comes from the file name `Main.java`.

`new Expense()` worked in the last lesson because when a class has no constructor, Java adds an empty one without parameters. As soon as you write your own, Java stops adding it.

## new allocates memory, runs the constructor, returns the object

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
2. Run the constructor, with `this` being the object from step 1.
3. Assign the finished object to the variable on the left of `=`.

## Forgetting this in a constructor leaves the fields unset

The code below leaves out `this.` in the constructor, to show what happens:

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

The program reports no error, but the expense has no data. Inside the constructor two things are called `note`, the parameter and the field. Without `this.`, `note` means the parameter, because a parameter hides a field of the same name. So `note = note` assigns the parameter to itself, and the field keeps its starting value.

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

Its job is to set the data the object needs, so it is ready to use. An ordinary method can be called any number of times once the object exists. If you write no constructor, Java adds one without parameters.
:::
