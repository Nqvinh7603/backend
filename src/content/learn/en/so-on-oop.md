---
title: "Review sheet: OOP, List, Map, errors"
goal: Go over the whole stage in ten minutes and find what is still missing.
minutes: 12
kind: sheet
---

The lessons of this stage were all about one thing: how to arrange data and code so that a growing program stays readable. Cover the right-hand column, look at the left and say each one out loud. Where you get stuck, open that lesson; there is no need to reread everything.

## One sentence each

| Thing | Remember |
| --- | --- |
| [Class, object](https://steelreed.com/en/learn/class-va-object/) | A class is the description; an object is one thing made from it. |
| [Constructor](https://steelreed.com/en/learn/constructor-va-this/) | Runs on `new`, so an object is complete from birth. `this` is the object the code is working on. |
| [Reference](https://steelreed.com/en/learn/tham-chieu-va-null/) | A variable holds directions to an object. Assigning copies the directions, not the object. |
| [Encapsulation](https://steelreed.com/en/learn/dong-goi/) | Fields are `private` and change through methods that check, so an object never ends up invalid. |
| [static, final](https://steelreed.com/en/learn/static-va-final/) | `static` belongs to the class; `final` means assigned once. |
| [record, enum](https://steelreed.com/en/learn/record-va-enum/) | `record` for data that does not change, `enum` for a fixed set of values. |
| [Interface](https://steelreed.com/en/learn/interface-va-da-hinh/) | Names the methods a class must have and leaves the writing to each class. The caller need not know which class it is. |
| [Inheritance](https://steelreed.com/en/learn/ke-thua/) | For when "the child is a parent" is true and will stay true. Otherwise keep the other object as a field. |
| [Exception](https://steelreed.com/en/learn/exception/) | Thrown by a method that cannot do its job, caught where someone knows what to do. |
| [List](https://steelreed.com/en/learn/list/) | Ordered, indexed, grows by itself. |
| [Map, Set](https://steelreed.com/en/learn/map-va-set/) | `Map` looks up by key; `Set` keeps no duplicates. |
| [Generics](https://steelreed.com/en/learn/generics/) | `List<Expense>` lets the compiler reject anything that is not an `Expense`. |
| [Lambda](https://steelreed.com/en/learn/lambda/) | A piece of behaviour you can hand to another method. |
| [Stream, Optional](https://steelreed.com/en/learn/stream-va-optional/) | A stream passes elements through steps. `Optional` says there may be nothing. |
| [Money, dates](https://steelreed.com/en/learn/tien-va-ngay-gio/) | `long` counts đồng, `BigDecimal` handles decimals. `LocalDate` is a day, `Instant` is a moment. |
| [Files](https://steelreed.com/en/learn/doc-ghi-file/) | Data that outlives the program. What you open must be closed; `try (…)` does it for you. |

## Read the code, remember the rest

This uses most of what is in the table. Guess the two lines of output before you look, knowing that a map prints as `{key=value}`.

```java run
enum Category {
    FOOD, TRANSPORT
}

record Expense(Category category, long amount) {
    Expense {
        if (amount <= 0) {
            throw new IllegalArgumentException("The amount must be above 0");
        }
    }
}

void main() {
    List<Expense> expenses = new ArrayList<>();
    expenses.add(new Expense(Category.FOOD, 45_000));
    expenses.add(new Expense(Category.TRANSPORT, 90_000));
    expenses.add(new Expense(Category.FOOD, 30_000));

    Map<Category, Long> totals = new TreeMap<>();
    for (Expense expense : expenses) {
        totals.merge(expense.category(), expense.amount(), Long::sum);
    }
    IO.println(totals);

    try {
        expenses.add(new Expense(Category.FOOD, -5));
    } catch (IllegalArgumentException e) {
        IO.println("Not saved: " + e.getMessage());
    }
}
```

```output
{FOOD=75000, TRANSPORT=90000}
Not saved: The amount must be above 0
```

## Easy to mix up

| You write | What happens | Do instead |
| --- | --- | --- |
| `b = a;` and then change the object through `b` | You see the change through `a` too, because there is one object | Create a new object when you need two |
| `map.get("x")` with a missing key | You get `null`, and using it throws `NullPointerException` | `getOrDefault`, or check first |
| Removing while a `for` walks the list | Usually throws `ConcurrentModificationException` | `removeIf` |
| `equals` without `hashCode` | A `HashMap` cannot find the key | Write both, or use a `record` |
| `catch (Exception e) { }` | The error vanishes and nobody knows | Catch the exact type, handle it or let it go on |
| `double` for money | Fractions are only approximate, so long sums drift | `long` for đồng, `BigDecimal` when there are decimals |

## Ask yourself

::::deep[Why keep fields `private` instead of letting any code change them?]
So that every change passes a method that checks it. When a balance is wrong, you read a few methods of one class, not the whole program.
::::

::::deep[A method takes a `List` rather than an `ArrayList`. What is gained?]
The caller may pass any kind of list. The method relies only on what `List` promises and does not care what is inside.
::::

::::deep[How does a `HashMap` find one key among a million without looking at all of them?]
It computes the key's `hashCode` to know which bucket to open, then compares the few keys in that bucket with `equals`.
::::

::::deep[When do you throw an exception, and when do you return an `Optional`?]
If finding nothing is normal, return an `Optional`. If the data is wrong or the work cannot go on, throw.
::::

::::deep[Why does a stream do nothing until `toList()` or `sum()`?]
Steps such as `filter` and `map` only describe the work. Elements start to move when the last step asks for a result.
::::

::::deep[What is wrong with inheriting just to reuse a few methods?]
The child receives everything from the parent, including what does not fit, and breaks when the parent changes. Keep the other object as a field and call only what you need.
::::

## When to move on

You can add a new command to the expense tracker, for example `find pho`, and you know which class the code belongs in. If you are unsure, redo [Map and Set](https://steelreed.com/en/learn/map-va-set/) and [Exceptions](https://steelreed.com/en/learn/exception/) first. The Spring Boot stage uses both all the time.
