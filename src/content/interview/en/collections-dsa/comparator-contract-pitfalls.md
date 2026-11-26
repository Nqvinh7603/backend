---
title: "Which Comparator mistakes cause bugs, like (a, b) -> a - b or the violates its general contract error?"
level: mid
access: pro
order: 160
tags: [comparator, sorting, treeset]
posts: [thuat-toan-co-ban-phan-2, treemap-comparator-va-iterator]
related: [comparable-vs-comparator, java-arrays-sort-timsort, mutable-key-hashmap-treeset]
---

## Short answer

A comparator must be a consistent total order: sign-symmetric, transitive, and returning the same result on every call. `(a, b) -> a - b` overflows when the values are large with opposite signs, flipping the sign of the result. TimSort detects violations and throws `IllegalArgumentException: Comparison method violates its general contract!`. And `TreeSet`/`TreeMap` treat `compare == 0` as a duplicate, so a comparator on a single field silently "swallows" elements.

## Deep dive

### Overflow

```java
Comparator<Integer> bad = (a, b) -> a - b;
bad.compare(Integer.MIN_VALUE, 1);   // MIN_VALUE - 1 overflows to MAX_VALUE: positive, wrong!
Comparator<Integer> good = Integer::compare;           // or Comparator.naturalOrder()
```

### Contract violations

Typical causes:

- Not symmetric: `return a.x < b.x ? -1 : 1;` — never returns 0, so `compare(a, a)` is 1.
- Not transitive: "approximately equal" comparisons with a threshold (`abs(a - b) < 0.01 → 0`), or messily mixed criteria.
- Not stable over time: using `Math.random()`, `System.currentTimeMillis()`, or a field another thread mutates during the sort.
- Inconsistent handling of `null` or `NaN`.

To debug: write a test checking the three properties on real data (property-based testing with jqwik fits well), log the violating pair, then rewrite with `Comparator.comparing(...).thenComparing(...)`.

### TreeSet size stays 1

```java
Set<Employee> set = new TreeSet<>(Comparator.comparing(Employee::dept));
set.add(new Employee("IT", "An"));
set.add(new Employee("IT", "Binh"));
set.size(); // 1 — compare == 0, so it's treated as a duplicate
```

`TreeSet` never calls `equals`. Fix it with a unique tiebreaker: `.thenComparing(Employee::id)`.

## Tips & follow-ups

- Follow-up: why does the contract error appear only sometimes? TimSort detects it only when it hits the right data pattern while merging runs, typically with more than 32 elements.
- Bonus point: for `double`, use `Double.compare` so `NaN` and `-0.0` are handled correctly.
- **Common misconception:** `a - b` is safe because "the numbers aren't that big". IDs, timestamps and `long` money amounts cast to `int` overflow easily.
