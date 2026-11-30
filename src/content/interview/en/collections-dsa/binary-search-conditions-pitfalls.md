---
title: "What do you need before you can use binary search, and what are the usual implementation bugs?"
level: junior
access: free
order: 530
subtopic: algorithms
tags: [algorithms, binary-search]
posts: [de-quy-va-tim-kiem-nhi-phan]
related: [big-o-complexity, recursion-base-case-stack-overflow]
---

## Short answer

The data must be **sorted** (more generally **monotonic**: a condition false in the first part and true in the rest) and support **O(1) random access**, like an array or `ArrayList`. Each step discards half, so it's **O(log n)**: a billion elements take ~30 steps. Classic bugs: **`mid = (low + high) / 2` overflowing** and **infinite loops from wrong bound updates**.

## 1. What does a correct implementation look like?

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

## 2. What are the common traps?

- **Overflow**: when `lo + hi` exceeds `Integer.MAX_VALUE` (arrays over ~1 billion elements) the sum goes negative and so does `mid`. This bug sat in the JDK for nearly 10 years.
- **Bounds**: mixing `[lo, hi]` with `[lo, hi)` skips elements or loops forever. Pick one convention and stick to it.
- **Duplicates**: the standard version returns **any one position** among elements equal to `key`. For the first one, search for the "lower bound": keep narrowing left on equality.
- **Unsorted data**: undefined result, no exception.

## 3. What does `Arrays.binarySearch` return when not found?

`-(insertionPoint) - 1`, where the insertion point is where the key would go to keep the order.

```java
int[] a = {10, 20, 30};
Arrays.binarySearch(a, 5);    // -1 (insert at 0)
Arrays.binarySearch(a, 25);   // -3 (insert at 2)
int pos = -(result + 1);      // recover the insertion point
```

Always negative, even when the insertion point is 0.

## 4. Can binary search be used beyond arrays?

Yes, as **binary search on the answer**, as long as the condition is monotonic:
- the smallest capacity that meets an SLA;
- the first version that introduced a bug (`git bisect`);
- an optimal timeout.

## Summary

- Needs: monotonic data + O(1) random access.
- O(log n): a billion elements in ~30 steps.
- `mid = lo + (hi - lo) / 2` to avoid overflow.
- Keep one bounds convention; for duplicates, search the lower bound.

## Follow-up questions

- **Why not binary search a `LinkedList`?** Reaching `mid` is O(n), losing the whole advantage.
- **Where do databases use the idea?** B-tree indexes are a block-based variant, optimized for disk reads.
- **Trap:** "`binarySearch` returns `-1` when not found." It returns a negative number encoding the insertion point; `-1` is only one case.
