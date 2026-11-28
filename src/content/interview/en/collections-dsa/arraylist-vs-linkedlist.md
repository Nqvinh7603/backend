---
title: "How do ArrayList and LinkedList differ, and when do you use each?"
level: junior
access: free
order: 20
tags: [collections, list]
posts: [java-collections-ben-trong-jdk, cau-truc-du-lieu, java-collections-list-set-map]
related: [big-o-complexity, stack-queue-arraydeque, fail-fast-iterator-cme]
---

## Short answer

**`ArrayList` is backed by a contiguous array**: `get(i)` is O(1), appending is amortized O(1), inserting/removing in the middle is O(n). **`LinkedList` is a doubly linked list**: `get(i)` is O(n), and insert/remove is O(1) **only when you're already at that node**. In practice **you almost always pick `ArrayList`**; for a double-ended queue pick **`ArrayDeque`**.

## 1. Why does `get(i)` differ?

- **Array**: elements sit next to each other, address = base + i × element size. One calculation, O(1).
- **Linked list**: no precomputed address, so you walk from the head (or tail) through each `next`, O(n).

## 2. How does `ArrayList` grow?

When the array is full it allocates one **about 1.5× larger** (`old + (old >> 1)`) and copies with `System.arraycopy`.

- Capacity grows geometrically, so the total copy cost over n adds is O(n): **each add is amortized O(1)**.
- If you know the size, pass `initialCapacity` to avoid copies.

## 3. How do they compare?

| Criterion | `ArrayList` | `LinkedList` |
|---|---|---|
| `get(i)` | O(1) | O(n) |
| Append | amortized O(1) | O(1) |
| Insert/remove in the middle | O(n) shifting | O(n) to find + O(1) to link |
| Memory per element | ~4–8 byte reference | ~24–32 byte node |
| Cache locality | good | poor |

## 4. When does `LinkedList` win?

- Continuous inserts/removes through a **`ListIterator` already at the right spot**.
- Repeated removal from the head, but **`ArrayDeque` does that better**.

With n in the thousands, inserting in the middle of an `ArrayList` still often wins: `arraycopy` over contiguous memory beats walking scattered nodes.

## Summary

- `ArrayList`: an array, O(1) access, cache-friendly.
- `LinkedList`: nodes, O(n) access, memory-hungry.
- `LinkedList`'s O(1) insert needs an O(n) search first.
- Default to `ArrayList`; use `ArrayDeque` for queues.

## Follow-up questions

- **Singly vs doubly linked list?** Doubly adds `prev`, so removing a node you hold is O(1), at the cost of more memory.
- **How does a plain `int[]` differ from `ArrayList`?** Fixed size, keeps primitives, no boxing.
- **What does `list.remove(1)` remove on a `List<Integer>`?** The element at index 1; to remove the value 1 call `list.remove(Integer.valueOf(1))`.
- **Trap:** "`LinkedList` inserts in O(1), so middle inserts are faster." You must find the position first, which is O(n).
