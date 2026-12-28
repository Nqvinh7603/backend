---
title: Streams and Optional
goal: Filter, sort and add up data in a chain of steps that reads from top to bottom.
minutes: 18
---

"What were the two most expensive food items this month?" The question fits on one line. With loops you filter into a list, sort it, cut it to two, then collect the notes. That is over a dozen lines, and the reader has to go through all of them to see which question they answer.

## Filter, sort, group and add up data with a stream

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

Read the part that creates `top` line by line: from all the expenses, keep the food ones, sort them from most to least expensive, take the first 2, turn each into its note, gather them in a list. The lines of code follow almost the same order as the question.

A stream is a chain of processing steps that takes elements one at a time from a source, here the list `all`. Every call to `.stream()` creates a new stream. The stream holds no data, and the list `all` is the same after it has run. The list that `toList` returns cannot be changed.

For the total, `mapToLong` turns each expense into a `long` and `sum` adds them up. It is `long` because the sum of many `int`s can go past the limit of an `int` (about 2.1 billion).

The longest piece is `collect(Collectors.groupingBy(…))`. It does what you wrote yourself in the lesson on maps: split the expenses by category, add up each category, return a `Map`. The first argument says where to get the key, the second what to calculate for each group.

## Optional and the NoSuchElementException from get()

The last line asks for the first expense on fun, and this month there is none. When nothing is found, `findFirst` does not return `null`. It always returns an `Optional`, an object that either holds exactly one value or is empty. The return type alone tells you there may be no result.

`map` changes the value inside the `Optional`, if there is one. `orElse` takes the value out, or returns the fallback you give when the `Optional` is empty. If you call `get()` without checking first, the program fails when the `Optional` is empty:

```java fails
void main() {
    List<Integer> amounts = List.of(45000, 90000);
    IO.println(amounts.stream().filter(a -> a > 100000).findFirst().get());
}
```

```output
java.util.NoSuchElementException: No value present
```

No expense is above 100,000, so the `Optional` is empty. Use `orElse(0)` when a fallback makes sense, and `ifPresent(a -> …)` when you only want to act if there is a value.

## Streams are lazy: middle steps run only with a final step

From the code it looks as if `filter` goes through the whole list before `map` begins. Let each step print a line and see:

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

45000 goes through both steps before 12000 is even taken out. And 70000 is never processed, because there are already 2 results. Middle steps such as `filter`, `map` and `limit` are called intermediate operations: when you call them, the stream only records them. A final step such as `toList` is called a terminal operation: only then does the stream run and send the elements through the steps one by one. This is called being lazy. It lets the stream stop early, and no temporary lists are needed in between.

`sorted` is an exception. To know which expense comes first it has to see them all, so it gathers every element it receives, sorts them, and only then passes them to the next step.

## A stream can be used only once

Keep a stream in a variable to use it twice, and the second use fails:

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

`count()` counts the elements, and it is a final step as well. Once a stream has run its final step, it cannot be used again. If you need two results, call `.stream()` on the original list twice, since the list is what holds the data.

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
