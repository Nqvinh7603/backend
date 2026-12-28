---
title: Records and enums
goal: Write short data types with records, and allow only a fixed list of choices with enums.
minutes: 16
---

The class `Expense` only has to carry three values, and still you write the fields, the constructor and a method to read each field. When all that is done you print one expense, and the screen says `Main$Expense@5e91993f`, which tells you nothing about its contents.

At the end of the month you add up the money by category and find another problem. The category is a string. Some days you typed "Food", other days "food", and your spending on meals is split into two groups.

Java has `record` for the first problem and `enum` for the second.

## Declare a record instead of a class that only holds data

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

`record Expense(String note, Category category, int amount)` declares a record, a kind of class made for holding data. You list the type and name of each field, and Java generates the rest:

- three `private final` fields and a constructor that takes all three values;
- three methods for reading, `note()`, `category()` and `amount()`, named after the fields without `get`;
- `toString()`, the method called when you print an object, so the output is now readable;
- `equals()`, which compares field by field.

The last two lines of the output show how `equals` differs from `==`. The two coffees have the same contents, so `equals` gives `true`. They are still two objects, so `==` gives `false`.

## Create a new record to change a value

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

The fields of a record are `final`, so they cannot be reassigned once the record exists. (With the record in its own file, the message is `amount has private access in Expense`.) To get the right price, you create a new record. Step through to see object `#1` stay as it was while object `#2` has the right price. Calling `note()` jumps to the `record` line, because Java generated that method from it.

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

You have to create a new object, but in return you can pass this expense to any method without worrying that the method changes it, as happened to Lan's wallet in the lesson References and null. There is one exception: if a field holds an object that can be changed, such as an array, the contents of that object can still change.

For an object whose values change many times under its own rules, like the wallet with `withdraw`, keep writing an ordinary class.

## Use an enum for a fixed list of values

An `enum` is a type with a fixed list of values that you name, like a drop-down on a form. A `Category` variable can only be one of those three values, or `null`. Mistype it as `Category.FOD` and the code does not compile, so one category can no longer end up under two names.

Each value of an enum is one single object, created once when the enum is first used. That makes `==` the right way to compare enums. And being objects, they can carry data, such as a label to print:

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

`FOOD("Food")` calls the enum's constructor with that label. The last value is followed by `;` because more code comes after it. `Category.values()` returns an array of all the values, in the order you wrote them.

The `switch` in `monthlyLimit` works without a `default`, because the compiler knows that `Category` has only three values. That helps when you add a category for gifts:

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

The compiler points at the `switch` that is missing a `case`. Had you written `default -> 0` to be on the safe side, the code would compile and gifts would get a limit of 0 without any warning. When you can list every value, leave out `default`.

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
