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

**`Comparable`** is the **natural order** written inside the class, one per class. **`Comparator`** is a way to compare **outside the class**, as many as you like.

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

## 1. How do you write each?

Like lining up students: "by student number" is the natural order; "by height" or "by score" is a one-off ordering.

```java
record Employee(String dept, String name, int salary) implements Comparable<Employee> {
    public int compareTo(Employee o) { return name.compareTo(o.name); }
}
list.sort(Comparator.comparing(Employee::dept)
    .thenComparing(Employee::salary, Comparator.reverseOrder()));
```

## 2. When to pick which?

| Situation | Pick |
|---|---|
| Obvious, single order (date, amount) | `Comparable` |
| Library class you cannot change | `Comparator` |
| Many orderings: by name, by salary | `Comparator` |

## 3. Why stay consistent with `equals`?

Keep `compareTo == 0` exactly when `equals` is true; otherwise `TreeSet` and `HashSet` disagree.

```java
var a = new BigDecimal("2.0"); var b = new BigDecimal("2.00");
new TreeSet<>(List.of(a, b)).size();   // 1 (compareTo = 0)
new HashSet<>(List.of(a, b)).size();   // 2 (equals differs)
```

## Follow-up questions

- **What about `null` elements?** Wrap with `Comparator.nullsLast(...)` or `nullsFirst`.
- **Reverse the order?** Call `.reversed()` or use `Comparator.reverseOrder()`.
- **Trap:** "The result must be exactly -1, 0, 1." Only the sign matters, so compare with 0.
