---
title: "What is the difference between Comparable and Comparator, and when do you use each?"
level: junior
access: pro
order: 210
subtopic: sorting-comparing
tags: [collections, sorting, comparator]
posts: [treemap-comparator-va-iterator]
related: [comparator-contract-pitfalls, hash-linked-tree-set-map-choice, merge-sort-vs-quicksort]
quiz:
  question: "You must sort `User` by name on one screen and by creation date on another; `User` lives in a library you cannot change. What do you use?"
  options:
    - "Make `User` implement `Comparable` twice with two types"
    - "Two `Comparator`s, e.g. `Comparator.comparing(User::name)`"
    - "Override `User.equals` so `sort` knows the order"
    - "Add a `Comparable` to `User` with a static flag picking the key"
  answer: 1
  why: "A `Comparator` lives outside the class and you can have as many as you like, which suits classes you cannot edit or need several orders. `Comparable` gives one natural order and requires changing the class."
  wrong:
    - "A class cannot implement the same generic interface twice, and the library's `User` cannot be edited anyway."
    - "`equals` only says equal or not, never which comes first. `sort` needs `compareTo` or a `Comparator`."
    - "It still requires editing `User`, which is not allowed. A static flag is also global state, so two screens sorting at once clash."
---

## Short answer

`Comparable` is the natural order, written inside the class, one per class. `Comparator` is a comparison written outside it, and you can create one for every ordering you need.

```mermaid
flowchart TD
  C["record Employee"] -->|"inside, only one"| A["Comparable<br/>compareTo by name"]
  C -->|"outside, many"| B["Comparator<br/>compare"]
  B --> B1["comparing(Employee::dept)"]
  B1 --> B2["thenComparing salary<br/>descending"]
```

**3 points to say:**

1. `Comparable`: one single order, edited inside the class.
2. `Comparator`: many orderings, works for any class.
3. Only the sign of the result matters: negative, 0, positive.

## 1. `Comparable` for the default order, `Comparator` for the rest

The staff directory is always sorted by name, so that order goes into `compareTo` on `Employee`. The payroll report groups people by department, highest salary first within each one. Only that screen needs it, so you build a `Comparator` on the spot:

```java
record Employee(String dept, String name, int salary) implements Comparable<Employee> {
    public int compareTo(Employee o) { return name.compareTo(o.name); }
}
list.sort(Comparator.comparing(Employee::dept)
    .thenComparing(Employee::salary, Comparator.reverseOrder()));
```

The directory calls `list.sort(null)` or `Collections.sort(list)`, and Java uses `compareTo`.

## 2. Use a `Comparator` for classes you can't edit

`Comparable` means editing the class itself, and you can't edit a class that ships in a jar. A `Comparator` stays outside, so it can sort anything, including classes without a `compareTo`.

For your own class, check whether it has an order everyone would think of first, the way dates and amounts do. If so, implement `Comparable`. If people would ask "sorted by what?", leave it to a `Comparator`.

## 3. Keep `compareTo` consistent with `equals`

Whether the `BigDecimal` values `2.0` and `2.00` count as one element or two depends on the set:

```java
var a = new BigDecimal("2.0"); var b = new BigDecimal("2.00");
new TreeSet<>(List.of(a, b)).size();   // 1 (compareTo = 0)
new HashSet<>(List.of(a, b)).size();   // 2 (equals differs)
```

`TreeSet` treats a `compareTo` of 0 as a duplicate and never calls `equals`. When you write your own `compareTo`, make it return 0 exactly when `equals` returns `true`. With the `Employee` above, two people with the same name in different departments would lose one of them in a `TreeSet`.

## Follow-up questions

- **What about `null` elements?** Wrap with `Comparator.nullsLast(...)` or `nullsFirst`.
- **Reverse the order?** Call `.reversed()` or use `Comparator.reverseOrder()`.
- **Trap:** `if (a.compareTo(b) == 1)` works some of the time and fails the rest, because `"d".compareTo("a")` returns 3. Always compare with 0.
