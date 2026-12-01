---
title: "What do you need before you can use binary search, and what are the usual implementation bugs?"
level: junior
access: free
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
---

## Short answer

The data must be **monotonic** (sorted) with **O(1) random access**; each step drops half, so it is **O(log n)**. Classic bugs: **overflow when computing `mid`** and **infinite loops from wrong bound updates**.

```mermaid
flowchart TD
  S["lo = 0, hi = n - 1"] --> C{"lo ≤ hi?"}
  C -->|"Yes"| M["mid = lo + (hi - lo) / 2"]
  C -->|"No"| N["Return -(lo + 1)"]
  M -->|"a[mid] below key"| L["lo = mid + 1, loop"]
  M -->|"a[mid] above key"| H["hi = mid - 1, loop"]
  M -->|"equal"| F["Return mid"]
```

**3 points to say:**

1. Needs **monotonic** data and **O(1) random access**; **O(log n)**: a billion elements take only ~30 steps.
2. Write **`mid = lo + (hi - lo) / 2`** to avoid **overflow**; wrong bound updates cause **infinite loops**.
3. Keep **one bound convention**; with duplicates find the **lower bound**; on a miss `Arrays.binarySearch` returns a **negative encoded insertion point**.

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

## Follow-up questions

- **Why not binary search a `LinkedList`?** Reaching `mid` is O(n), losing the whole advantage.
- **Where do databases use the idea?** B-tree indexes are a block-based variant, optimized for disk reads.
- **Trap:** "`binarySearch` returns `-1` when not found." It returns a negative number encoding the insertion point; `-1` is only one case.
