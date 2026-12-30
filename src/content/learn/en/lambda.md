---
title: Lambdas
goal: Hand a piece of behaviour to another method, the way you hand over a number.
minutes: 16
---

The expense tracker has three methods that are identical except for the condition in the `if` line: one picks expenses above 50,000 đồng, one the food, one those without a note. Java lets you pass a whole condition as a parameter, and that way the three methods become one.

## A lambda passes a filter condition through Predicate

**The method `filter` receives its condition as the parameter `rule`, and the caller writes the actual condition as a lambda.**

```java run
record Expense(String category, String note, int amount) {}

List<Expense> filter(List<Expense> all, Predicate<Expense> rule) {
    List<Expense> kept = new ArrayList<>();
    for (Expense expense : all) {
        if (rule.test(expense)) {
            kept.add(expense);
        }
    }
    return kept;
}

void main() {
    List<Expense> all = new ArrayList<>();
    all.add(new Expense("food", "Pho", 45000));
    all.add(new Expense("transport", "Petrol", 90000));
    all.add(new Expense("food", "Hotpot", 250000));

    Predicate<Expense> isBig = e -> e.amount() > 50000;
    IO.println(filter(all, isBig).size());
    IO.println(filter(all, e -> e.category().equals("food")).size());

    all.sort(Comparator.comparing(Expense::amount).reversed());
    IO.println(all.get(0).note());
}
```

```output
2
2
Hotpot
```

Read `e -> e.amount() > 50000` as: take `e`, give back the result of `e.amount() > 50000`. This short way of writing a method without a name is called a lambda. The line that creates `isBig` filters nothing yet; the condition is evaluated only when `filter` calls `rule.test(expense)`.

To store a lambda in a variable you need a type. Java comes with a few:

| Type | Takes | Gives back | Called with |
| --- | --- | --- | --- |
| `Predicate<T>` | One `T` | True or false | `test` |
| `Function<T, R>` | One `T` | Something of type `R` | `apply` |

- `Comparator<T>` compares two `T`s: a negative number if the first goes first, positive if it goes after, 0 if they are equal.
- `Expense::amount` is a shorter way to write `e -> e.amount()`, called a method reference.
- `Comparator.comparing(Expense::amount)` compares by amount, smallest first, and `.reversed()` turns that around.
- `all.sort(…)` reorders the list `all` itself and creates no new list.

A single expression on the right of the arrow needs no `return`. With braces, the inside is made of statements, and without `return` the code does not compile:

```java fails
void main() {
    Predicate<Integer> isBig = amount -> { amount > 50000; };
}
```

```output
error: not a statement
```

Write `{ return amount > 50000; }`, or drop the braces altogether.

## A lambda is an object of a functional interface

**A lambda is an object that implements an interface with exactly one method without a body, and the lambda is that body.**

Step through and watch the line that creates `isBig`: the lambda body does not run until `rule.test(…)` is called.

```java trace
interface Rule {
    boolean test(int amount);
}

int count(int[] amounts, Rule rule) {
    int found = 0;
    for (int amount : amounts) {
        if (rule.test(amount)) {
            found++;
        }
    }
    return found;
}

void main() {
    int limit = 50000;
    Rule isBig = amount -> amount > limit;
    int[] amounts = {45000, 90000};
    IO.println(count(amounts, isBig));
}
```

```output
1
```

A method without a body is called an abstract method. An interface with exactly one of them is called a functional interface, such as `Predicate` or the `Rule` above. Methods that already have a body, such as `reversed` in `Comparator`, do not count.

## A lambda can only use final or effectively final variables

**A local variable used by a lambda may be assigned only once. Assign it again and the code does not compile.**

```java fails
void main() {
    int limit = 50000;
    Predicate<Integer> isBig = amount -> amount > limit;
    limit = 100000;
    IO.println(isBig.test(70000));
}
```

```output
error: local variables referenced from a lambda expression must be final or effectively final
```

When the lambda is created, Java copies the value of `limit` into the lambda object. If `limit` could change to 100,000, the copy would still say 50,000, and nobody reading the code could tell which number the lambda compares with.

The variable must be `final`, or be assigned only once without the word `final`, which is called effectively final. If you need another limit, create another variable.

## Your turn

You get a list of orders, with filtering and sorting already in place. Write only three lambdas: which orders are paid, which are big, and how to compare two orders.

## Check yourself

::::deep[You create a lambda that prints something, but nobody calls it. What is on the screen?]
Nothing. Creating a lambda only prepares the behaviour. Its body runs when some code calls the interface's method.
::::

::::deep[Can you assign a lambda to an interface with two abstract methods?]
No. A lambda has one body, and the compiler cannot tell which method it belongs to.
::::

::::deep[What is a short way to remove the 0 đồng expenses from an `ArrayList`?]
`all.removeIf(e -> e.amount() == 0)`. It takes a `Predicate` and handles the removal itself, so you avoid the "removing while looping" error from the List lesson.
::::

## When an interviewer asks

:::interview[What is a functional interface, and what does it have to do with lambdas?]{level=junior}
**It is an interface with exactly one abstract method, and a lambda is a short way to write that method's body.**

`Predicate`, `Function` and `Comparator` are all of this kind. A lambda can use a variable of the method around it, as long as that variable is never reassigned. The reason is that the lambda keeps a copy of the value, and it may run after the method that created it has finished.
:::
