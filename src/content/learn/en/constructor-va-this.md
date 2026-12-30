---
title: Constructors and this
goal: Create objects that are complete from the start, and know who "this" is.
minutes: 12
---

One line in the tracker says `null: 35000 đồng`, because somebody created an expense and forgot to set `note`. Java gave no error, so with 40 expenses a month it will happen again.

## Write a constructor that requires all the data

**A constructor asks for all the data when the object is created. Leave a value out and the code does not compile.**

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

| Part of the code | Meaning |
| --- | --- |
| `Expense(String note, int amount) { … }` | The constructor, which runs at every `new Expense(…)`. Its name must be the class name, with no return type in front, not even `void` |
| `this` | "This very object", the one being created |
| `this.note = note` | Stores the parameter `note` in the object's field `note` |

The two values after `new` go into the two parameters, in that order. If somebody still writes `new Expense()` as in the last lesson:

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

`required` is what the constructor needs, `found` is what you passed. `Main.Expense` is still your class `Expense`; the `Main` part comes from the file name `Main.java`.

`new Expense()` worked in the last lesson because when a class has no constructor, Java adds an empty one. Once you write your own, Java stops adding it.

## new allocates memory, runs the constructor, returns the object

**`new` creates an empty object first, and then the constructor fills in its fields.**

Step through and watch object `#1`.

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

1. Set aside memory for the object, with its fields starting at `null` and 0.
2. Run the constructor, with `this` being the object from step 1.
3. Assign the finished object to the variable on the left of `=`.

## Forgetting this in a constructor leaves the fields unset

**Without `this.`, the parameter is assigned to itself and the field keeps its starting value. Nothing reports an error.**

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

Inside the constructor two things are called `note`. Plain `note` means the parameter, because a parameter hides a field of the same name. The field is `this.note`.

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

Its job is to set the data the object needs, so it is ready to use. An ordinary method can be called any number of times once the object exists. If you write no constructor, Java adds one without parameters.
:::
