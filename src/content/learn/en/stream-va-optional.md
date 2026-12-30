---
title: Streams and Optional
goal: Filter, sort and add up data in a chain of steps that reads from top to bottom.
minutes: 18
---

"What were the two most expensive food items this month?" With loops you filter into a list, sort it, cut it to two, then collect the notes. That is over a dozen lines, and the reader has to go through all of them to see which question they answer.

## Filter, sort, group and add up data with a stream

**A stream is a chain of steps that handles elements one at a time, and it reads almost like the question itself.**

```java run
record Expense(String category, String note, int amount) {}

void main() {
    List<Expense> all = List.of(
            new Expense("food", "Pho", 45000),
            new Expense("transport", "Petrol", 90000),
            new Expense("food", "Hotpot", 250000),
            new Expense("food", "Bun cha", 50000));

    List<String> top = all.stream()
            .filter(e -> e.category().equals("food"))
            .sorted(Comparator.comparing(Expense::amount).reversed())
            .limit(2)
            .map(Expense::note)
            .toList();
    IO.println(top);

    long total = all.stream().mapToLong(Expense::amount).sum();
    IO.println("Total: " + total);

    Map<String, Long> byCategory = all.stream()
            .collect(Collectors.groupingBy(Expense::category, Collectors.summingLong(Expense::amount)));
    IO.println("Food: " + byCategory.get("food"));

    Optional<Expense> fun = all.stream().filter(e -> e.category().equals("fun")).findFirst();
    IO.println(fun.map(Expense::note).orElse("Nothing spent on fun yet"));
}
```

```output
[Hotpot, Bun cha]
Total: 435000
Food: 345000
Nothing spent on fun yet
```

| Step | What it does |
| --- | --- |
| `.filter(…)` | Keeps the food expenses |
| `.sorted(…)` | Sorts from most to least expensive |
| `.limit(2)` | Takes the first 2 |
| `.map(…)` | Turns each expense into its note |
| `.toList()` | Gathers them in a list, which cannot be changed |
| `mapToLong(…).sum()` | Turns each expense into a `long` and adds them up, because the sum of many `int`s can pass about 2.1 billion |
| `collect(Collectors.groupingBy(…))` | Returns a `Map`: the first argument says where to get the key, the second what to calculate for each group |

Every call to `.stream()` creates a new stream. The stream holds no data, and the list `all` is the same after it has run.

## Optional and the NoSuchElementException from get()

**An `Optional` holds exactly one value or is empty, and calling `get()` on an empty one makes the program fail.**

The last line of the example above looks for an expense on fun, and this month there is none. `findFirst` then returns an empty `Optional`, not `null`, so the return type alone tells you there may be no result.

```java fails
void main() {
    List<Integer> amounts = List.of(45000, 90000);
    IO.println(amounts.stream().filter(a -> a > 100000).findFirst().get());
}
```

```output
java.util.NoSuchElementException: No value present
```

| You want to | Use |
| --- | --- |
| Change the value inside, if there is one | `map` |
| Take the value out, with a fallback when empty | `orElse(0)` |
| Act only if there is a value | `ifPresent(a -> …)` |

## Streams are lazy: middle steps run only with a final step

**The middle steps do nothing until there is a final step. Then each element goes through all the steps in turn.**

Let each step print a line and see:

```java trace
void main() {
    List<Integer> amounts = List.of(45000, 12000, 90000, 70000);
    List<String> result = amounts.stream()
            .filter(a -> {
                IO.println("filter " + a);
                return a > 40000;
            })
            .map(a -> {
                IO.println("  map " + a);
                return a / 1000 + "k";
            })
            .limit(2)
            .toList();
    IO.println(result);
}
```

```output
filter 45000
  map 45000
filter 12000
filter 90000
  map 90000
[45k, 90k]
```

45000 goes through both steps before 12000 is even taken out. And 70000 is never processed, because there are already 2 results.

Middle steps (intermediate operations) such as `filter`, `map` and `limit` are only recorded when you call them. The stream runs once it reaches a final step (terminal operation) such as `toList`. This is called being lazy. It lets the stream stop early, and no temporary lists are needed.

`sorted` is an exception: it has to gather every element it receives and sort them before passing them on.

## A stream can be used only once

**Once a stream has run its final step, it cannot be used again. For two results, call `.stream()` twice.**

```java fails
void main() {
    Stream<Integer> amounts = List.of(45000, 90000).stream();
    IO.println(amounts.count());
    IO.println(amounts.toList());
}
```

```output
java.lang.IllegalStateException: stream has already been operated upon or closed
```

`count()` counts the elements and is a final step as well, so the `toList()` after it fails. The data is still in the original list.

## Your turn

Print the most expensive items of one category, then the total for that category. Write each part as one short stream.

## Check yourself

::::deep[You write `all.stream().filter(e -> { IO.println("x"); return true; });` and nothing more. What is printed?]
Nothing. Without a final step, the middle steps never run.
::::

::::deep[Does it matter if `.limit(2)` comes before `.filter(…)`?]
It can. The stream then takes the first 2 elements and filters only those. The order of the steps is the order of the work.
::::

::::deep[Why is it better for a search method to return `Optional` than `null`?]
The return type says there may be no result, and the caller has to take the value out of the `Optional` to use it. With `null`, a caller who forgets to check only finds out at run time, with a `NullPointerException`.
::::

## When an interviewer asks

:::interview[What does it mean that streams are lazy?]{level=junior}
**Middle steps such as `filter` and `map` do nothing until there is a final step such as `toList` or `sum`.**

When it runs, one element goes through all the steps before the next one starts, except for steps that need to see everything, such as `sorted`. That is how `limit` and `findFirst` can stop early. A stream runs only once.
:::
