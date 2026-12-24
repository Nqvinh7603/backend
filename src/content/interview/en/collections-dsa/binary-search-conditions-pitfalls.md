---
title: "What do you need before you can use binary search, and what are the usual implementation bugs?"
level: junior
access: pro
order: 530
subtopic: algorithms
tags: [algorithms, binary-search]
posts: [de-quy-va-tim-kiem-nhi-phan]
related: [big-o-complexity, recursion-base-case-stack-overflow]
quiz:
  question: "In a binary search over a very large array, what can go wrong with `int mid = (lo + hi) / 2;`?"
  options:
    - "`lo + hi` overflows `int` into a negative; write `lo + (hi - lo) / 2`"
    - "Integer division rounds wrongly, so it is always off by one"
    - "Nothing; it is just a little slower than using a bit shift"
    - "An infinite loop, because with this formula `mid` always equals `lo`"
  answer: 0
  why: "When `lo + hi` exceeds `Integer.MAX_VALUE`, the sum wraps to a negative and `mid` becomes a negative index. Infinite loops come from wrong bound updates, not from the `mid` formula."
  wrong:
    - "Integer division rounding down is intended: `mid` always stays within `[lo, hi]`, with no off-by-one."
    - "There is a real bug: with large `lo` and `hi` the sum passes `Integer.MAX_VALUE` and `mid` becomes a negative index."
    - "`mid` equals `lo` only when `hi` is at most 1 away. Infinite loops come from wrong bound updates, not this formula."
---

## Short answer

You need **sorted** data with **O(1) index access**; each step drops half, so it's **O(log n)**.

```mermaid
flowchart TD
  S["lo = 0, hi = n - 1"] --> C{"lo ≤ hi?"}
  C -->|"Yes"| M["mid = lo + (hi - lo) / 2"]
  C -->|"No"| N["Return -(lo + 1)"]
  M -->|"a[mid] less than key"| L["lo = mid + 1, loop"]
  M -->|"a[mid] greater than key"| H["hi = mid - 1, loop"]
  M -->|"equal"| F["Return mid"]
```

**3 points to say:**

1. 1 billion elements take only ~30 steps.
2. Write `mid = lo + (hi - lo) / 2` to avoid overflow.
3. Wrong bound updates loop forever.

## 1. What does the standard version look like?

Like guessing a number from 1 to 100: guess 50, hear "higher", drop the lower half, keep halving.

```java
int lo = 0, hi = a.length - 1;
while (lo <= hi) {
    int mid = lo + (hi - lo) / 2;
    if (a[mid] < key) lo = mid + 1; else if (a[mid] > key) hi = mid - 1; else return mid;
}
return -(lo + 1);   // same as Arrays.binarySearch
```

## 2. Which pitfalls are common?

- **Overflow**: `(lo + hi) / 2` on a huge array pushes the sum past `Integer.MAX_VALUE`, making it negative.
- **Bounds**: mixing `[lo, hi]` with `[lo, hi)` skips elements or loops forever; pick one convention and keep it.
- **Duplicates**: the standard version returns any matching position; for the first one, search for the "lower bound".
- **Unsorted data**: wrong results with no error.

## 3. What does `Arrays.binarySearch` return when not found?

`-(insertion point) - 1`: always negative, even when the insertion point is 0.

```java
int[] a = {10, 20, 30};
Arrays.binarySearch(a, 5);    // -1 (insert at 0)
Arrays.binarySearch(a, 25);   // -3 (insert at 2)
```

## Follow-up questions

- **Why not binary search a `LinkedList`?** Getting the `mid` element costs O(n), so the advantage is gone.
- **Can it work outside arrays?** Yes, as long as the condition is monotonic: finding the first bad version (`git bisect`).
- **Trap:** "`binarySearch` returns `-1` when not found." It returns a negative number encoding the insertion point; `-1` is just one case.
