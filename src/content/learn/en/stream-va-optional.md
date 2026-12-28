---
title: Streams and Optional
goal: Filter, sort and add up data in a chain of steps that reads from top to bottom.
minutes: 18
---

You want the three most expensive food items. With loops, you filter into a list, sort it, cut it to three, then collect the notes. That is over a dozen lines, and the reader has to guess what the question was.

## In plain words

A **stream** is a processing line: elements pass one after another through the steps you declare. Think of a belt that sorts fruit: drop the bad ones, stick on a label, pack the crate. A stream holds no data and does not change the original list.

An **Optional** is a box that either holds exactly one value or is empty. A method that returns an `Optional` tells its caller openly: there may be no result.

## Try it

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
| `stream()` | Start a line from a list |
| `filter` | Keep the elements that meet a condition |
| `sorted` | Sort with a `Comparator` |
| `limit(2)` | Take at most the first 2 elements |
| `map` | Turn each element into something else, here an expense into its note |
| `toList` | Gather the result into a list that cannot be changed |
| `mapToLong(…).sum()` | Turn into `long` numbers and add. Adding many `int`s can go past what an `int` holds. |
| `collect(…)` | Gather the result in the way you pass in. `groupingBy(key, how to combine)` splits into groups by key, reduces each group to one value and gives a `Map`. `summingLong` combines by adding. |
| `findFirst` | Take the first element, returned in an `Optional` |

For an `Optional`: `map` changes the value inside if there is one; `orElse` takes the value out, or uses a fallback when the box is empty.

## Inside the machine

A stream does not finish all of `filter` before it starts `map`. It is **lazy**: the middle steps are only noted down and do nothing yet. The last step, such as `toList`, pulls **one element at a time** through the whole line. Step through and see execution jump back and forth between the two steps.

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

70000 is never touched. Once there are 2 results, the line stops. Being lazy lets a stream stop early, and steps such as `filter` and `map` need no temporary list in between.

`sorted` is an exception: to know what comes first it has to see everything, so it gathers every element that reaches it before letting any continue.

## Common mistakes

**Using a stream twice.** The line runs only once:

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

`count()` counts the elements and is a final step too, so after it the line has already run. If you need two results, call `.stream()` on the original list twice.

**Opening an `Optional` without asking.**

```java fails
void main() {
    List<Integer> amounts = List.of(45000, 90000);
    IO.println(amounts.stream().filter(a -> a > 100000).findFirst().get());
}
```

```output
java.util.NoSuchElementException: No value present
```

`get()` on an empty box throws. Use `orElse(0)` when a fallback makes sense, or `ifPresent(a -> …)` to act only when there is a value.

## Your turn

Print the most expensive items of one category, then the total for that category. Each part is one short chain.

## Check yourself

::::deep[You write `all.stream().filter(e -> { IO.println("x"); return true; });` and nothing more. What is printed?]
Nothing. Without a final step, the line never runs.
::::

::::deep[Does it matter if `.limit(2)` comes before `.filter(…)`?]
It can. The stream then takes the first 2 elements and filters only those. The order of the steps is the order of the work.
::::

::::deep[Why is it better for a search method to return `Optional` than `null`?]
The return type says there may be no result, and you have to open the box to use it. With `null`, a caller who forgets to check only finds out at run time, with a `NullPointerException`.
::::

## When an interviewer asks

:::interview[What does it mean that streams are lazy?]{level=junior}
**Middle steps such as `filter` and `map` do nothing until there is a final step such as `toList` or `sum`.**

When it runs, one element goes through the whole line before the next one starts, except for steps that need to see everything, such as `sorted`. That is how `limit` and `findFirst` can stop early. A stream runs only once.
:::
