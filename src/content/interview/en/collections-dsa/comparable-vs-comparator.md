---
title: "What is the difference between Comparable and Comparator, and when do you use each?"
level: junior
access: free
order: 210
subtopic: sorting-comparing
tags: [collections, sorting, comparator]
posts: [treemap-comparator-va-iterator]
related: [comparator-contract-pitfalls, hash-linked-tree-set-map-choice, merge-sort-vs-quicksort]
---

## Short answer

**`Comparable`** defines a class's **natural order** inside the class (`compareTo`), one per class. **`Comparator`** is a **separate** comparison strategy (`compare`); you can create as many as you like, for classes you can't modify or when you need several orderings. Since Java 8, build comparators with factories like **`comparing`, `thenComparing`**.

## 1. How do you write each?

```java
record Employee(String dept, String name, int salary) implements Comparable<Employee> {
    public int compareTo(Employee o) { return name.compareTo(o.name); }   // natural order
}

Comparator<Employee> byDeptThenSalaryDesc =
    Comparator.comparing(Employee::dept)
              .thenComparing(Employee::salary, Comparator.reverseOrder());

list.sort(byDeptThenSalaryDesc);
Comparator<Employee> nullSafe = Comparator.nullsLast(byDeptThenSalaryDesc);
```

## 2. When do you choose which?

| Situation | Choose |
|---|---|
| An obvious, single order (amounts, dates, version codes) | `Comparable` |
| A library class you can't modify | `Comparator` |
| Several orderings: by name, salary, department | `Comparator` |
| Context-dependent order (locale, UI requirements) | `Comparator` |

## 3. What does the return value mean?

- **Negative**: `a` comes before `b`.
- **0**: equal.
- **Positive**: `a` comes after `b`.

Only **the sign** matters, not the magnitude. `TreeMap`, `TreeSet`, `PriorityQueue` and `Collections.sort` all rely on this contract.

## 4. Why stay consistent with `equals`?

Keep `compareTo == 0` **if and only if** `equals`. Otherwise `TreeSet` and `HashSet` disagree on the same data.

```java
var a = new BigDecimal("2.0"); var b = new BigDecimal("2.00");
a.compareTo(b);                        // 0
a.equals(b);                           // false
new TreeSet<>(List.of(a, b)).size();   // 1
new HashSet<>(List.of(a, b)).size();   // 2
```

## Summary

- `Comparable`: one natural order, inside the class.
- `Comparator`: many strategies, outside the class.
- Use `comparing`/`thenComparing`/`reversed`/`nullsLast`.
- Only the sign of the result matters; stay consistent with `equals`.

## Follow-up questions

- **Why is `(a, b) -> a - b` dangerous?** It overflows with large values; use `Integer.compare`.
- **Comparing primitive fields without boxing?** `Comparator.comparingInt`, `comparingLong`.
- **Trap:** "`compareTo` must return exactly -1/0/1." Only the sign matters; callers must compare with 0, not with -1.
