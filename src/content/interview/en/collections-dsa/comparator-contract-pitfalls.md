---
title: "Which Comparator mistakes cause bugs, like (a, b) -> a - b or the violates its general contract error?"
level: mid
access: pro
order: 230
subtopic: sorting-comparing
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
---

## Short answer

A comparator must be a **consistent total order**: sign-symmetric, transitive, stable. **`a - b` overflows**, TimSort throws **`Comparison method violates its general contract!`** when it spots a violation, and `TreeSet` treats **`compare == 0` as a duplicate**.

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

1. Never use **`(a, b) -> a - b`** (overflows with large values of opposite sign); use **`Integer.compare`**, **`Comparator.comparing`**.
2. A comparator must be **symmetric, transitive, stable**; on a violation **TimSort** throws the contract error, often only sometimes.
3. **`TreeSet`/`TreeMap`** treat **`compare == 0` as equal**: add a **unique tie-breaker** so no element is lost.

## 1. What's wrong with `a - b`?

```java
Comparator<Integer> bad = (a, b) -> a - b;
bad.compare(Integer.MIN_VALUE, 1);   // MIN_VALUE - 1 overflows to MAX_VALUE: positive, wrong!
Comparator<Integer> good = Integer::compare;   // or Comparator.naturalOrder()
```

IDs, timestamps and `long` amounts cast to `int` overflow easily.

## 2. What causes "violates its general contract"?

- **Asymmetry**: `return a.x < b.x ? -1 : 1;` never returns 0, so `compare(a, a)` = 1.
- **Non-transitivity**: "almost equal" comparisons with a threshold (`abs(a - b) < 0.01 → 0`), or criteria mixed haphazardly.
- **Instability over time**: using `Math.random()`, `System.currentTimeMillis()`, or fields changed by another thread during the sort.
- **Inconsistent handling of `null` or `NaN`**.

## 3. How do you debug it?

1. Write tests checking the three properties (symmetry, transitivity, consistency) on real data; property-based testing with jqwik fits well.
2. Log the violating pair.
3. Rewrite with `Comparator.comparing(...).thenComparing(...)`.

## 4. Why does the `TreeSet` keep only 1 element?

```java
Set<Employee> set = new TreeSet<>(Comparator.comparing(Employee::dept));
set.add(new Employee("IT", "An"));
set.add(new Employee("IT", "Bình"));
set.size();   // 1 (compare == 0, so treated as a duplicate)
```

`TreeSet` **never calls `equals`**. Fix it with a unique tie-breaker: `.thenComparing(Employee::id)`.

## Follow-up questions

- **Why does the contract error only appear sometimes?** TimSort only detects it when the right data pattern shows up while merging runs, usually with more than 32 elements.
- **How do you compare `double`s?** `Double.compare`, which handles `NaN` and `-0.0` correctly.
- **Trap:** "`a - b` is safe because the numbers aren't that big." `long` values cast to `int` and real data outgrow assumptions fast.
