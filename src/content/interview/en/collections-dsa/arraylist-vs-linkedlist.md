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

`ArrayList` is backed by a contiguous array: `get(i)` is O(1), appending is amortized O(1), inserting or removing in the middle is O(n) because elements shift. `LinkedList` is a doubly linked list: `get(i)` is O(n), and insert/remove is O(1) only once you are already at that node. In practice you almost always pick `ArrayList`; for a double-ended queue pick `ArrayDeque`.

## Deep dive

### Why access to the i-th element differs

An array stores elements next to each other, so address = base + i × element size: one calculation, O(1). A linked list has no computable address; you walk from the head (or tail, for a doubly linked list) through each `next`, O(n).

### How ArrayList grows

When the array is full, it allocates a new one about 1.5× larger (`old + (old >> 1)`) and copies with `System.arraycopy`. Because capacity grows geometrically, total copying over n adds is O(n), so each add is amortized O(1). If you know the size up front, pass `initialCapacity` to avoid copies.

### Comparison

| | `ArrayList` | `LinkedList` |
|---|---|---|
| `get(i)` | O(1) | O(n) |
| Append | amortized O(1) | O(1) |
| Insert/remove middle | O(n) shift | O(n) find + O(1) link |
| Memory per element | ~4–8 byte reference | ~24–32 byte node |
| Cache locality | good | poor |

`LinkedList` only wins when you keep inserting/removing through a `ListIterator` already positioned there, or repeatedly remove from the head — and `ArrayDeque` does the latter better. A plain array (`int[]`) differs from `ArrayList` by having a fixed size and holding primitives without boxing.

## Tips & follow-ups

- Mention cache locality: shifting with `arraycopy` is often faster than walking nodes, so middle inserts into an `ArrayList` still beat `LinkedList` for a few thousand elements.
- Follow-up: singly vs doubly linked list? Doubly has `prev`, so removing a node you hold is O(1), at the cost of extra memory.
- Trap: with `List<Integer>`, `list.remove(1)` removes index 1; to remove the value 1 call `list.remove(Integer.valueOf(1))`.
- **Common misconception:** "LinkedList inserts in O(1), so middle inserts are faster." You must first reach the position, which is O(n).
