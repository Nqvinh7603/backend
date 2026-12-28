---
title: Records and enums
goal: Write short data types with records, and allow only a fixed list of choices with enums.
minutes: 16
---

The class `Expense` only has to carry three values, and still you write the fields, the constructor and a method to read each field. When all that is done you print one expense, and the screen says `Main$Expense@5e91993f`.

At the end of the month there is another surprise. The category is a string. Some days you typed "Food", other days "food", and your spending on meals is split into two groups.

Java has a short way to write each of these properly.

## One line in place of a class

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

`record Expense(String note, Category category, int amount)` is a class made for carrying data. You name the fields and Java writes the rest:

- three `private final` fields and a constructor that takes all three values;
- three methods for reading, `note()`, `category()` and `amount()`, named after the fields without `get`;
- `toString()`, the method called when you print an object, so the output is now readable;
- `equals()`, which compares field by field.

The last two lines of the output show how `equals` differs from `==`. The two coffees have the same contents, so `equals` gives `true`. They are still two objects, so `==` gives `false`.

## Wrong price, new slip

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

The fields of a record are `final`, so once it exists they are settled. (With the record in its own file, the message is `amount has private access in Expense`.) It is like a printed receipt: if it is wrong, you print another one. Step through to see `#1` stay as it was while `#2` is the correct one. Calling `note()` jumps to the `record` line, because Java wrote that method from it.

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

That is a little more work. In return you can hand this expense to any method without worrying that it gets changed behind your back, as Lan's wallet did in the lesson on references. The one gap is an array field, whose slots can still be reassigned.

For something that changes many times under its own rules, like the wallet with `withdraw`, keep writing an ordinary class.

## Categories from a fixed list

An `enum` is a type with a fixed list of values that you name, like a drop-down on a form. A `Category` variable can only be one of those three values, or `null`. Mistype it as `Category.FOD` and the code does not compile, so "food" can no longer sneak in next to "Food".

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

The `switch` in `monthlyLimit` works without a `default`, because the compiler knows there are only three values. That pays off on the day you add a category for gifts:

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

It points straight at the method that needs one more line. Had you written `default -> 0` to be on the safe side, the code would compile and gifts would quietly get a limit of 0. When you can list every value, leave out `default`.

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
