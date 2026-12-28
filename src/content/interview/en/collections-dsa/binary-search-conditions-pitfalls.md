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

The data has to be sorted already, and reading an element by index has to be O(1). Each step throws away half, so the search takes O(log n).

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

## 1. Implementing binary search with a loop

Look for 25 in `{10, 20, 30}`. The first `mid` is 1, where 20 is less than 25, so `lo` moves up to 2. Next `mid` is 2, where 30 is too big, so `hi` drops back to 1. Now `lo` has passed `hi` and the loop stops.

```java
int lo = 0, hi = a.length - 1;
while (lo <= hi) {
    int mid = lo + (hi - lo) / 2;
    if (a[mid] < key) lo = mid + 1; else if (a[mid] > key) hi = mid - 1; else return mid;
}
return -(lo + 1);   // same as Arrays.binarySearch
```

On an unsorted array this code still runs and returns a wrong answer. Searching for 30 in `{30, 10, 20}` gives −4, meaning "not there", although it sits in the first slot.

## 2. The `lo + hi` overflow and wrong bound updates

With `lo` = 1.5 billion and `hi` = 2 billion, the sum of 3.5 billion passes `Integer.MAX_VALUE` (about 2.1 billion). `(lo + hi) / 2` comes out as −397,483,648 and the array access throws. `lo + (hi - lo) / 2` gives the correct 1.75 billion.

The second bug is in the bounds. The code above counts `hi` as part of the search range, which goes with `lo <= hi` and `hi = mid - 1`. Others start with `hi = a.length`, leaving `hi` out. Mix the two and you skip elements or loop forever, so pick one and stay with it.

With duplicates, this version returns any one of the matching positions. If you need the first, write the lower bound version.

## 3. `Arrays.binarySearch` returns a negative when nothing is found

When nothing is found, `Arrays.binarySearch` returns `-(insertion point) - 1`. The extra 1 keeps an insertion point of 0 negative, so it can't be confused with "found at index 0".

```java
int[] a = {10, 20, 30};
Arrays.binarySearch(a, 5);    // -1 (insert at 0)
Arrays.binarySearch(a, 25);   // -3 (insert at 2)
```

## Follow-up questions

- **Why not binary search a `LinkedList`?** Getting the `mid` element costs O(n), so the advantage is gone.
- **Can it work outside arrays?** Yes, as long as the condition is monotonic: finding the first bad version (`git bisect`).
- **Trap:** Check for "not found" with `if (index == -1)` and a `-3` gets through, then gets used as an index. Test `index < 0` instead.
