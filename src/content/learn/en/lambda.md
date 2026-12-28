---
title: Lambdas
goal: Hand a piece of behaviour to another method, the way you hand over a number.
minutes: 16
---

In the code of the expense tracker, three methods sit next to each other: one picks expenses above 50,000 đồng, one picks the food, one picks those without a note. The three methods are identical except for the condition in the `if` line.

An amount or a category name can be passed in as a parameter. What differs here is a whole condition, and Java lets you pass a condition as a parameter too. That way the three methods become one.

## A lambda passes a filter condition through Predicate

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

The method `filter` contains no specific condition. It receives the condition as the parameter `rule`, and calls `rule.test(expense)` on each expense to find out whether to keep it. The condition is written where `filter` is called, for example `e -> e.amount() > 50000`. In words: take `e`, give back the result of `e.amount() > 50000`. A short way of writing a method without a name, like this one, is called a lambda.

The line that creates `isBig` does not filter anything yet. The condition in the lambda is evaluated only when `filter` calls `rule.test(expense)`, once per expense.

A single expression on the right of the arrow needs no `return`. If you use braces, the inside is made of statements, like a normal method body, and without `return` the code does not compile:

```java fails
void main() {
    Predicate<Integer> isBig = amount -> { amount > 50000; };
}
```

```output
error: not a statement
```

Write `{ return amount > 50000; }`, or drop the braces altogether.

To store a lambda in a variable you need a type, and Java comes with a few. `Predicate<T>` takes a `T` and answers true or false; you call it with `test`. `Function<T, R>` takes a `T` and gives back something of type `R`; you call it with `apply`. `Comparator<T>` compares two `T`s and gives a negative number if the first goes first, a positive one if it goes after, and 0 if they are equal.

The last two lines of the example use a `Comparator`. `Expense::amount` is an even shorter way to write `e -> e.amount()`, called a method reference. `Comparator.comparing(Expense::amount)` compares by amount, smallest first, and `.reversed()` turns that around. Note that `all.sort(…)` reorders the list `all` itself and creates no new list.

## A lambda is an object of a functional interface

Java did not add a new kind of value for lambdas. `Predicate` is an interface, like the `Discount` you wrote earlier, with exactly one method that has no body, called an abstract method. When you write a lambda, Java gives you an object that implements this interface, and the part to the right of the arrow is the method body. An interface with exactly one abstract method is called a functional interface. Methods that already have a body, such as `reversed` in `Comparator`, do not count.

The example below defines its own functional interface, `Rule`. Step through and watch the line that creates `isBig`: the lambda body does not run until `rule.test(…)` is called.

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

## A lambda can only use final or effectively final variables

The lambda above also uses `limit`, a local variable declared outside the lambda. When the lambda is created, Java copies the value of `limit` into the lambda object. Now try to change `limit` afterwards:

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

If Java allowed this, `limit` would be 100,000 while the copy still said 50,000, and nobody reading the code could tell which number the lambda compares with. So Java refuses to compile it. A local variable used by a lambda must be `final`, or be assigned only once without the word `final`, which is called effectively final. If you need another limit, create another variable.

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
