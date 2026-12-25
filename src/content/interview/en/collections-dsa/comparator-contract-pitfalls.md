---
title: "Which Comparator mistakes cause bugs, like (a, b) -> a - b or the violates its general contract error?"
level: mid
access: pro
order: 230
subtopic: sorting-comparing
tier: extended
tags: [comparator, sorting, treeset]
posts: [thuat-toan-co-ban-phan-2, treemap-comparator-va-iterator]
related: [comparable-vs-comparator, java-arrays-sort-timsort, mutable-key-hashmap-treeset]
quiz:
  question: "When does the comparator `(a, b) -> a - b` on `Integer` sort incorrectly?"
  options:
    - "Never; it is the standard way to write an int comparator"
    - "When the list contains duplicate elements, which return 0"
    - "When the difference overflows `int`, e.g. big negative vs big positive"
    - "When the list exceeds 32 elements and TimSort switches to merging"
  answer: 2
  why: "`a - b` can leave the `int` range and flip sign, giving a wrong order or a contract violation. Use `Integer.compare` or `Comparator.naturalOrder()`; for duplicates `a - b` still correctly returns 0."
  wrong:
    - "The idiom is common but buggy: `a - b` overflows when the two values have opposite signs and are far apart."
    - "Duplicates give `a - b` equal to 0, which correctly means equal, so the sort stays right."
    - "List size does not break the comparator. The error depends on the values of `a` and `b`; a 2-element list can hit it."
---

## Short answer

A comparator must be **symmetric, transitive and stable**. Writing **`a - b`** easily **overflows**; violations make sort throw **"violates its general contract"**.

```mermaid
flowchart TD
  B["Broken comparator"] --> O["a - b overflows"]
  B --> T["Not transitive<br/>or not stable"]
  O --> X["TimSort throws<br/>IllegalArgumentException"]
  T --> X
  B --> Z["Compares one field"]
  Z -->|"compare == 0"| S["TreeSet drops elements"]
```

**3 points to say:**

1. Use `Integer.compare`, not `a - b`.
2. A contract violation makes sort throw, only sometimes.
3. `TreeSet` treats `compare == 0` as a duplicate.

## 1. What's wrong with `a - b`?

Like a 12-hour clock: past 12 it wraps back to 1. An `int` does the same: past its limit it wraps to a negative number.

```java
Comparator<Integer> bad = (a, b) -> a - b;
bad.compare(Integer.MIN_VALUE, 1);   // overflows to a positive: wrong
Comparator<Integer> good = Integer::compare;
```

## 2. Which three properties must hold?

- **Symmetric**: `compare(a, b)` and `compare(b, a)` have opposite signs.
- **Transitive**: a > b and b > c means a > c.
- **Stable**: the same two elements always give the same result (no random, no changing fields).

## 3. Why does a `TreeSet` keep only 1 element?

`TreeSet` never calls `equals`; it treats `compare == 0` as a duplicate.

```java
var set = new TreeSet<>(Comparator.comparing(Employee::dept));
set.add(new Employee("IT", "An"));
set.add(new Employee("IT", "Binh"));
set.size();   // 1 → add .thenComparing(Employee::name)
```

## Follow-up questions

- **How to debug a contract error?** Test the three properties on real data and log the violating pair.
- **Do duplicates break `a - b`?** No, duplicates still give 0 correctly; the bug is overflow.
- **Trap:** "A contract error shows up every time." It appears only with some data, so it slips past tests.
