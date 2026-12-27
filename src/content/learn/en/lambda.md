---
title: Lambdas
goal: Hand a piece of behaviour to another method, the way you hand over a number.
minutes: 16
---

You have a method that picks expenses above 50,000 đồng. Then you need the food ones, then the ones with an empty note. Three methods, the same line by line, apart from the condition in the `if`.

## In plain words

A **lambda** is a short piece of behaviour that you can store in a variable and pass to another method, like a value. You give the filter method "a way to choose", and it applies that to each element.

It is like giving someone who goes to the market a note: "pick the ones with a green stem". Writing the note picks nothing. The shopper takes each fruit in hand and follows the note.

## Try it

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

Read `e -> e.amount() > 50000` as "take `e`, give back the result of `e.amount() > 50000`". Left of the arrow is the parameter, right of it is the work. A single expression needs no `return`. Several parameters go in parentheses: `(a, b) -> …`.

Java comes with types for holding lambdas:

| Type | Takes and returns | Method to call |
| --- | --- | --- |
| `Predicate<T>` | Takes a `T`, returns a `boolean` | `test` |
| `Function<T, R>` | Takes a `T`, returns an `R` | `apply` |
| `Comparator<T>` | Takes two `T`s, returns a negative number if the first one goes first, a positive one if it goes after, 0 if they are equal | `compare` |

`Expense::amount` is a **method reference**, short for `e -> e.amount()`. `Comparator.comparing(Expense::amount)` creates a comparison by amount, smallest first. `.reversed()` turns it around. `all.sort(…)` reorders the list `all` itself by that comparison.

## Inside the machine

A lambda is not something entirely new. `Predicate` is an interface with exactly one abstract method (a method without a body), called a **functional interface**. Methods that already have a body in the interface, such as `reversed` in `Comparator`, do not count. When you write a lambda, Java gives you an object that implements that interface, and what stands right of the arrow is the method body.

Since only one method is missing, the compiler knows which method your lambda is the body of, and it knows the type of `e` too.

Below is an interface written by hand. Step through and watch the line that creates `isBig`: the lambda body does not run. It runs only when somebody calls `rule.test(…)`.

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

The lambda can use `limit`, a variable that lives outside it. When the lambda is created, Java **copies the value** of `limit` into the lambda object.

## Common mistakes

**Changing a variable the lambda uses.**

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

The lambda holds a copy. If `limit` changed, the copy and the original would disagree, and a reader could not tell which number counts. Java forbids it. The variable must be `final`, or **effectively final**: not marked `final`, but assigned only once. If you need another value, create a new variable.

**Using braces but forgetting `return`.**

```java fails
void main() {
    Predicate<Integer> isBig = amount -> { amount > 50000; };
}
```

```output
error: not a statement
```

With `{ }`, the inside is made of statements, like a normal method body. Write `{ return amount > 50000; }`, or drop the braces.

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
