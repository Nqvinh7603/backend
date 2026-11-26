---
title: "What do you need before you can use binary search, and what are the usual implementation bugs?"
level: junior
access: free
order: 80
tags: [algorithms, binary-search]
posts: [de-quy-va-tim-kiem-nhi-phan]
related: [big-o-complexity, recursion-base-case-stack-overflow]
---

## Short answer

The data must be **sorted** (more generally: monotonic — a condition that is false in the first part and true in the rest) and support **O(1) random access**, like an array or `ArrayList`. Each step discards half, so it's O(log n): a billion elements take about 30 steps. The classic bugs are `mid = (low + high) / 2` overflowing and infinite loops from wrong bound updates.

## Deep dive

```java
static int search(int[] a, int key) {
    int lo = 0, hi = a.length - 1;
    while (lo <= hi) {
        int mid = lo + (hi - lo) / 2;   // or (lo + hi) >>> 1
        if (a[mid] < key) lo = mid + 1;
        else if (a[mid] > key) hi = mid - 1;
        else return mid;
    }
    return -(lo + 1);                   // same as Arrays.binarySearch
}
```

### The traps

- **Overflow**: when `lo + hi` exceeds `Integer.MAX_VALUE` (arrays beyond ~1 billion elements), the sum goes negative and so does `mid`. This bug lived in the JDK for almost a decade before it was fixed.
- **Bounds**: mixing `[lo, hi]` with `[lo, hi)` skips elements or loops forever. Pick one convention and stick to it.
- **Duplicates**: the standard version returns any position among elements equal to `key`. For the first one, search a "lower bound": keep narrowing left on equality.
- **Unsorted input**: undefined result, no exception.

### Arrays.binarySearch when the key is missing

It returns `-(insertionPoint) - 1`, where the insertion point is where the key would go to keep the order. It's always negative, even when the insertion point is 0 (returns `-1`). Recover the insertion point with `-(result + 1)`.

### Beyond arrays

"Binary search on the answer": the smallest capacity that meets an SLA, the first bad version (`git bisect`), an optimal timeout — as long as the condition is monotonic.

## Tips & follow-ups

- Follow-up: why not binary search a `LinkedList`? Reaching `mid` is O(n), so the advantage disappears.
- Senior angle: a B-tree index in a DB is a block-oriented variant of search, optimized for the number of disk reads.
- **Common misconception:** `binarySearch` returns `-1` when the key is missing. It returns a negative number encoding the insertion point; `-1` is just one case.
