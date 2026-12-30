---
title: Records and enums
goal: Write short data types with records, and allow only a fixed list of choices with enums.
minutes: 16
---

The class `Expense` only holds three values, and still you write the fields, the constructor and a method to read each field. The category is a string, "Food" some days and "food" on others, so your spending on meals is split into two groups. Java has `record` for the first problem and `enum` for the second.

## Declare a record instead of a class that only holds data

**A `record` is a kind of class made for holding data: you list the fields, and Java generates the rest.**

```java run
enum Category {
    FOOD, TRANSPORT, BOOKS
}

record Expense(String note, Category category, int amount) {
}

void main() {
    Expense coffee = new Expense("Coffee", Category.FOOD, 35000);
    Expense same = new Expense("Coffee", Category.FOOD, 35000);
    IO.println(coffee.note());
    IO.println(coffee);
    IO.println(coffee.equals(same));
    IO.println(coffee == same);
}
```

```output
Coffee
Expense[note=Coffee, category=FOOD, amount=35000]
true
false
```

| Java generates | What it is for |
| --- | --- |
| `private final` fields and a constructor | Taking all three values |
| `note()`, `category()`, `amount()` | Reading each field, with no `get` in the name |
| `toString()` | Printing the object readably, not as `Main$Expense@5e91993f` |
| `equals()` | Comparing field by field |

The two coffees have the same contents, so `equals` gives `true`. They are still two objects, so `==` gives `false`.

## Create a new record to change a value

**The fields of a record cannot be reassigned. For a different value, create a new record.**

The coffee was 35,000 and you typed 53,000. Try to correct it:

```java fails
record Expense(String note, int amount) {
}

void main() {
    Expense coffee = new Expense("Coffee", 53000);
    coffee.amount = 35000;
}
```

```output
error: cannot assign a value to final variable amount
```

The fields of a record are `final`, so they cannot be reassigned once it exists. (With the record in its own file, the error is `amount has private access in Expense`.)

Step through to see object `#1` stay as it was while object `#2` has the right price. Calling `note()` jumps to the `record` line, because Java generated that method from it.

```java trace
record Expense(String note, int amount) {
}

void main() {
    Expense wrong = new Expense("Coffee", 53000);
    Expense right = new Expense(wrong.note(), 35000);
    IO.println(wrong.amount());
    IO.println(right.amount());
}
```

```output
53000
35000
```

- You can pass a record to any method without worrying that its data gets changed, as happened to Lan's wallet in the lesson References and null.
- One exception: if a field holds an array, or another object that can be changed, its contents can still change.
- For an object whose values change many times under its own rules, like the wallet with `withdraw`, keep using an ordinary class.

## Use an enum for a fixed list of values

**An `enum` is a type with a fixed list of values, so a mistyped name does not compile.**

A `Category` variable can only be one of the listed values, or `null`. Each value is one single object, so comparing with `==` is right, and it can carry data such as a label:

```java run
enum Category {
    FOOD("Food"), TRANSPORT("Getting around"), BOOKS("Books");

    final String label;

    Category(String label) {
        this.label = label;
    }
}

int monthlyLimit(Category category) {
    return switch (category) {
        case FOOD -> 3000000;
        case TRANSPORT -> 800000;
        case BOOKS -> 500000;
    };
}

void main() {
    for (Category category : Category.values()) {
        IO.println(category.label + ": " + monthlyLimit(category));
    }
}
```

```output
Food: 3000000
Getting around: 800000
Books: 500000
```

| Code | Meaning |
| --- | --- |
| `FOOD("Food")` | Calls the enum's constructor with that label |
| `;` after the last value | Needed because more code comes after it |
| `Category.values()` | An array of all the values, in the order you wrote them |

The `switch` above needs no `default`, because the compiler knows that `Category` has only three values. Add a category for gifts, forget the `switch`, and it tells you at once:

```java fails
enum Category {
    FOOD, TRANSPORT, BOOKS, GIFT
}

int monthlyLimit(Category category) {
    return switch (category) {
        case FOOD -> 3000000;
        case TRANSPORT -> 800000;
        case BOOKS -> 500000;
    };
}

void main() {
    IO.println(monthlyLimit(Category.GIFT));
}
```

```output
error: the switch expression does not cover all possible input values
```

Had you written `default -> 0`, the code would compile and gifts would get a limit of 0 without anyone knowing. When you can list every value, leave out `default`.

## Your turn

Work out the total for each category. The record `Expense` and the enum `Category` are there already; you write the method that adds up one category.

## Check yourself

::::deep[Why should the category be an enum and not a `String`?]
A misspelled string still runs, and your totals split into extra groups. A misspelled enum value does not compile.
::::

::::deep[Two records have equal values in every field. What do `equals` and `==` give?]
`equals` gives `true` because it compares contents. `==` gives `false` if the two objects came from two separate `new`s.
::::

::::deep[How can a `default` in a `switch` over an enum cost you some protection?]
With `default`, a new value goes to that branch, so the compiler reports nothing. Without it, any `switch` that returns a value like this one and misses the new category fails to compile.
::::

## When an interviewer asks

:::interview[When do you use a record, and when an ordinary class?]{level=junior}
**Use a record when the type only carries data and never changes after creation; use a class when the object's state changes under its own rules.**

An expense fits a record; a wallet whose balance goes up and down fits a class. A record comes with its constructor, reading methods, `equals`, `toString` and `hashCode` (the partner of `equals`, which you will meet in the lesson on maps and sets), so there is less code to get wrong.
:::
