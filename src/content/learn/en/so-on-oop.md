---
title: "Review sheet: OOP, List, Map, errors"
goal: Go over the whole stage in ten minutes and find what is still missing.
minutes: 12
kind: sheet
---

The lessons of this stage all teach how to arrange data and code so that a growing program stays readable. Cover the right-hand column, look at the left and explain each one out loud. If you do not remember one, reopen that lesson.

## OOP, List, Map and exceptions, one sentence each

| Term | Summary |
| --- | --- |
| [Class, object](https://steelreed.com/en/learn/class-va-object/) | A class describes data and methods; an object is one instance of it. |
| [Constructor](https://steelreed.com/en/learn/constructor-va-this/) | Runs on `new`, so a new object has all its data. `this` is the object the code is working on. |
| [Reference](https://steelreed.com/en/learn/tham-chieu-va-null/) | A variable holds a reference, which says which object it is. Assigning copies the reference, not the object. |
| [Encapsulation](https://steelreed.com/en/learn/dong-goi/) | Fields are `private` and change only through methods that check, so an object never holds invalid data. |
| [static, final](https://steelreed.com/en/learn/static-va-final/) | `static` belongs to the class, shared by all objects; `final` means assigned only once. |
| [record, enum](https://steelreed.com/en/learn/record-va-enum/) | `record` for data that does not change, `enum` for a fixed set of values. |
| [Interface](https://steelreed.com/en/learn/interface-va-da-hinh/) | Lists the methods a class must have; each class writes its own version. The caller need not know which class it is. |
| [Inheritance](https://steelreed.com/en/learn/ke-thua/) | For when the child is a kind of the parent, as a `Dog` is an `Animal`. Otherwise keep the other object as a field. |
| [Exception](https://steelreed.com/en/learn/exception/) | Thrown (`throw`) by a method that cannot do its job, caught (`catch`) by code that can handle it. |
| [List](https://steelreed.com/en/learn/list/) | An ordered list, accessed by index, that grows as you add elements. |
| [Map, Set](https://steelreed.com/en/learn/map-va-set/) | `Map` looks up a value by key; `Set` keeps no duplicates. |
| [Generics](https://steelreed.com/en/learn/generics/) | `List<Expense>` holds only `Expense` objects; adding anything else is a compile error. |
| [Lambda](https://steelreed.com/en/learn/lambda/) | A short way to write a function and pass it to a method, such as `e -> e.amount() > 0`. |
| [Stream, Optional](https://steelreed.com/en/learn/stream-va-optional/) | A stream processes elements in steps such as filtering, converting and summing. `Optional` says there may be no result. |
| [Money, dates](https://steelreed.com/en/learn/tien-va-ngay-gio/) | `long` counts đồng, `BigDecimal` handles decimals. `LocalDate` is a day, `Instant` is a moment. |
| [Files](https://steelreed.com/en/learn/doc-ghi-file/) | Data in a file is still there after the program ends. A file you open must be closed; `try (…)` does it for you. |

## An example with record, enum, TreeMap and exceptions

This code uses many terms from the table. Guess the two lines of output before you look, knowing that a map prints as `{key=value}`.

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

## Common mistakes with references, Map, List and exceptions

| You write | What happens | Do instead |
| --- | --- | --- |
| `b = a;` and then change the object through `b` | You see the change through `a` too, because there is one object | Create a new object when you need two |
| `map.get("x")` with a missing key | You get `null`, and using it throws `NullPointerException` | `getOrDefault`, or check first |
| Removing an element while a `for` loops over the list | Usually throws `ConcurrentModificationException` | `removeIf` |
| `equals` without `hashCode` | A `HashMap` cannot find the key | Write both, or use a `record` |
| `catch (Exception e) { }` | The error is ignored and leaves no trace | Catch the exact type, handle it or rethrow it |
| `double` for money | Fractions are only approximate, so long sums are off | `long` for đồng, `BigDecimal` when there are decimals |

## Review questions on OOP, HashMap, Optional and streams

::::deep[Why keep fields `private` instead of letting any code change them?]
So that every change passes a method that checks it. When a balance is wrong, you read a few methods of one class, not the whole program.
::::

::::deep[A method takes a `List` rather than an `ArrayList`. What is gained?]
The caller may pass any kind of list. The method calls only what the `List` interface has, and does not need to know how the elements are stored.
::::

::::deep[How does a `HashMap` find one key among a million without looking at all of them?]
It divides keys among slots called buckets. The key's `hashCode` says which bucket to open, then `equals` compares the few keys in it.
::::

::::deep[When do you throw an exception, and when do you return an `Optional`?]
If finding nothing is normal, return an `Optional`. If the data is wrong or the work cannot go on, throw.
::::

::::deep[Why does a stream do nothing until `toList()` or `sum()`?]
Steps such as `filter` and `map` only describe the work. Processing starts when you call a final step such as `toList()`.
::::

::::deep[What is wrong with inheriting just to reuse a few methods?]
The child class receives the methods and fields of the parent, including those that do not fit, and may break when the parent changes. Keep the other object as a field and call only what you need.
::::

## Add a command to the expense tracker before the next stage

Move on when you can add a new command to the expense tracker, for example `find pho`, and know which class the code belongs in. If you are unsure, redo [Map and Set](https://steelreed.com/en/learn/map-va-set/) and [Exceptions](https://steelreed.com/en/learn/exception/) first. The Spring Boot stage uses both all the time.
