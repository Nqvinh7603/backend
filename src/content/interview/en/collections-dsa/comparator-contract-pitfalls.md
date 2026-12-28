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

`a - b` can overflow `int` and flip sign, so the sort returns a wrong order or throws "violates its general contract". A comparator must be symmetric, transitive and consistent.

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

## 1. `a - b` overflows `int` when the values are far apart

Subtract 1 from `Integer.MIN_VALUE` and the result no longer fits in 32 bits, so it wraps to 2,147,483,647, a positive number. The comparator now claims the smallest `int` is larger than 1, and even a list holding only these two values comes out reversed.

```java
Comparator<Integer> bad = (a, b) -> a - b;
bad.compare(Integer.MIN_VALUE, 1);   // overflows to a positive: wrong
Comparator<Integer> good = Integer::compare;
```

`Integer.compare` uses `<` and `==` with no subtraction, so nothing can overflow.

## 2. TimSort throws when comparisons contradict each other

The `Comparator` contract asks for three things:

- Symmetric: `compare(a, b)` and `compare(b, a)` have opposite signs.
- Transitive: a > b and b > c means a > c.
- Consistent: the same pair always gives the same result, so don't compare random numbers or fields another thread is changing.

TimSort only notices a contradiction while merging, and only for some input orders. The rest of the time it returns a wrongly ordered list and says nothing.

## 3. `TreeSet` drops an element when `compare` returns 0

Two employees work in IT, yet the set keeps only An. `TreeSet` never calls `equals`; the comparator looks at `dept` alone and returns 0, so Binh counts as a duplicate.

```java
var set = new TreeSet<>(Comparator.comparing(Employee::dept));
set.add(new Employee("IT", "An"));
set.add(new Employee("IT", "Binh"));
set.size();   // 1 → add .thenComparing(Employee::name)
```

## Follow-up questions

- **How to debug a contract error?** Test the three properties on real data and log the violating pair.
- **Do duplicates break `a - b`?** No, duplicates still give 0 correctly; the bug is overflow.
- **Trap:** A green test on a handful of elements doesn't prove the comparator right. The contract error appears only with some data, so it easily reaches production.
