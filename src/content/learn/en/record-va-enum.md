---
title: Records and enums
goal: Write short data types with records, and allow only a fixed list of choices with enums.
minutes: 16
---

Your class `Expense` only carries three values, yet it needs fields, a constructor and a method to read each field. Print the object directly and you get something odd like `Main$Expense@5e91993f`. The category is a string, so one place says "Food", another says "food", and the monthly total splits into two groups.

## In plain words

A **record** is a kind of class made for carrying data. You list the fields and Java writes the rest. It is like a printed receipt: read it as often as you like, but you cannot edit it. If it is wrong, you print another one.

An **enum** is a type with a fixed list of values that you name. It is like a drop-down on a form: you pick one of the options and cannot type your own.

## Try it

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

From the single line `record Expense(…)`, Java writes all of this for you:

- Three `private final` fields and a constructor that takes all three values.
- Three methods for reading: `note()`, `category()`, `amount()`. They are named after the fields, without `get`.
- `toString()`, the method called when you print an object, which gives a readable line.
- `equals()`, which compares field by field. Two separate objects with the same contents are `equals`, while `==` is still `false`.

A `Category` can only be one of those three values (or `null`). Mistype it as `Category.FOD` and the code does not compile.

## Inside the machine

The fields of a record are `final`, so they cannot be assigned again once the record exists. For a different amount, you create a new record. Step through: `#1` stays as it was, `#2` is the corrected one. Calling `note()` jumps to the `record` line, because Java wrote that method for you from it.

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

In return, you can pass this record to any method without worrying, because nobody can change it: the number cannot be reassigned, and a `String` never changes. An array field would be different, since its slots can still be changed. The "Lan's wallet lost money" bug from the lesson on references cannot happen here.

In an enum, each value is **one single object**, created once when the enum is first used. Every `Category.FOOD` in your code leads to that same object, so comparing enums with `==` is correct.

Because they are objects, enum values can carry data, and they work with `switch`:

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

- `FOOD("Food")` calls the enum's constructor with that label. The list of values ends with a semicolon when more code follows.
- `Category.values()` returns an array of all values, in the order you wrote them. The loop `for (Category category : …)` takes the slots of the array one after another.
- This `switch` needs no `default`, because the compiler knows the full list.

## Common mistakes

**Adding a value and forgetting one place.** You add the category `GIFT` but not its limit:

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

This error is useful: it points at the exact place that needs another line. Had you written `default -> 0`, the code would compile and gifts would quietly get a limit of 0. With an enum, leave out `default` whenever you can list every value.

**Assigning to a record's field.**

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

When the record sits in its own file, the message is `amount has private access in Expense`. The fix is the same: create a new record. For something that changes many times under its own rules, like the wallet with `withdraw`, write an ordinary class.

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
With `default`, a new value always lands somewhere, so the compiler stays silent. Without it, any `switch` that returns a value like this one and misses the new category fails to compile.
::::

## When an interviewer asks

:::interview[When do you use a record, and when an ordinary class?]{level=junior}
**Use a record when the type only carries data and never changes after creation; use a class when the object's state changes under its own rules.**

An expense fits a record; a wallet whose balance goes up and down fits a class. A record comes with its constructor, reading methods, `equals`, `toString` and `hashCode` (the partner of `equals`, which you will meet in the lesson on maps and sets), so there is less code to get wrong.
:::
