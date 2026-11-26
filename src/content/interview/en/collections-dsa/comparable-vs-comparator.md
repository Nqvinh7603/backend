---
title: "What is the difference between Comparable and Comparator, and when do you use each?"
level: junior
access: free
order: 60
tags: [collections, sorting, comparator]
posts: [treemap-comparator-va-iterator]
related: [comparator-contract-pitfalls, hash-linked-tree-set-map-choice, stable-sort]
---

## Short answer

`Comparable` defines the **natural order** inside the class itself (`compareTo`), one per class. `Comparator` is a **separate** comparison strategy (`compare`); you can have as many as you like, for classes you can't modify or when you need several orderings. Since Java 8, build comparators with factories such as `comparing` and `thenComparing`.

## Deep dive

```java
record Employee(String dept, String name, int salary) implements Comparable<Employee> {
    public int compareTo(Employee o) { return name.compareTo(o.name); } // natural order
}

Comparator<Employee> byDeptThenSalaryDesc =
    Comparator.comparing(Employee::dept)
              .thenComparing(Employee::salary, Comparator.reverseOrder());

list.sort(byDeptThenSalaryDesc);
Comparator<Employee> nullSafe = Comparator.nullsLast(byDeptThenSalaryDesc);
```

### Which one to choose

| Situation | Choose |
|---|---|
| One obvious order (money, dates, version numbers) | `Comparable` |
| Library class you can't modify | `Comparator` |
| Several orderings: by name, salary, department | `Comparator` |
| Context-dependent order (locale, UI requirement) | `Comparator` |

### Return value convention

Negative if `a` comes before `b`, zero if equal, positive if after. Only the sign matters, not the magnitude. `TreeMap`, `TreeSet`, `PriorityQueue` and `Collections.sort` all rely on it.

Keep `compareTo` **consistent with `equals`** (`compareTo == 0` exactly when `equals`), otherwise `TreeSet` and `HashSet` give different results on the same data. `BigDecimal` is the famous inconsistent case: `2.0` and `2.00` compare as 0 but are not `equals`.

## Tips & follow-ups

- Follow-up: why is `(a, b) -> a - b` dangerous? It overflows for large values; use `Integer.compare`.
- Use `Comparator.comparingInt` to avoid boxing when comparing primitive fields.
- **Common misconception:** `compareTo` must return exactly -1/0/1. Only the sign is meaningful; callers must compare against 0, not -1.
