---
title: "How do ArrayList and LinkedList differ, and when do you use each?"
level: junior
access: pro
order: 130
subtopic: choose-collection
tags: [collections, list]
posts: [java-collections-ben-trong-jdk, cau-truc-du-lieu, java-collections-list-set-map]
related: [big-o-complexity, stack-queue-arraydeque, fail-fast-iterator-cme, array-vs-arraylist]
quiz:
  question: "You insert into the middle of a 1-million-element list with `list.add(500_000, x)`. Which statement is true?"
  options:
    - "`LinkedList` inserts in O(1), so it is always much faster than `ArrayList`"
    - "`ArrayList` inserts in O(1) because it writes a single array slot"
    - "Both are O(n): `LinkedList` walks to the node, `ArrayList` shifts elements"
    - "`LinkedList` inserts in O(log n) by walking from the nearer end"
  answer: 2
  why: "`LinkedList`'s O(1) insert only holds once you are already at the node; reaching an index is still O(n). `ArrayList` shifts with `System.arraycopy`, which is cache-friendly and usually faster in practice."
  wrong:
    - "Insertion is O(1) only once you are at the node. `add(500_000, x)` must first walk half a million nodes."
    - "Overwriting one slot is `set`. `add` in the middle must shift the half million elements after it."
    - "Starting from the nearer end at most halves the steps, still O(n). A linked list cannot skip ahead."
---

## Short answer

**`ArrayList`** is a **contiguous array**, `get(i)` is **O(1)**. **`LinkedList`** is **linked nodes**, `get(i)` is **O(n)**. In practice you **almost always pick `ArrayList`**.

```mermaid
flowchart TD
  N["Need a list"] --> Q{"Add/remove<br/>at both ends?"}
  Q -->|"Yes"| D["ArrayDeque"]
  Q -->|"No"| A["ArrayList"]
  A --> W["Contiguous array<br/>fast reads"]
```

**3 points to say:**

1. `ArrayList`: `get(i)` O(1), add at the end O(1).
2. `LinkedList` must walk to the node, O(n).
3. For a double-ended queue use `ArrayDeque`.

## 1. Why does `get(i)` differ?

`ArrayList` is a street of numbered houses: know the number and walk straight there. `LinkedList` is a chain of clue notes: to reach note 100 you read the 99 before it.

- **Array**: address = array start + i × element size, one calculation.
- **Linked list**: follow `next` one node at a time from the head (or tail).

## 2. Quick comparison?

| Criterion | `ArrayList` | `LinkedList` |
|---|---|---|
| `get(i)` | O(1) | O(n) |
| Add at end | O(1) amortized | O(1) |
| Insert in the middle | O(n) shifting | O(n) find + O(1) link |
| Memory per element | ~4–8 bytes | ~24–32 bytes |

## 3. Which inserts in the middle faster?

Both are O(n). `ArrayList` shifts elements with `System.arraycopy` over contiguous memory, which the CPU reads very fast; `LinkedList` jumps across scattered nodes. So in practice `ArrayList` usually wins.

## Follow-up questions

- **How does `ArrayList` grow?** When full it allocates an array ~1.5x bigger and copies; across many adds each add is O(1).
- **What does `list.remove(1)` remove on a `List<Integer>`?** The element at index 1; to remove the value 1 call `remove(Integer.valueOf(1))`.
- **Trap:** "`LinkedList` inserts in O(1), so middle inserts are faster." You must find the position first, which is O(n).
