---
title: "How do ArrayList and LinkedList differ, and when do you use each?"
level: junior
access: free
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
---

## Short answer

**`ArrayList`** is a **contiguous array** (`get(i)` O(1)); **`LinkedList`** is **doubly linked nodes** (`get(i)` O(n)). In practice you **almost always pick `ArrayList`**; for a double-ended queue pick **`ArrayDeque`**.

```mermaid
flowchart TD
  N["Need a list"] --> Q{"Add/remove<br/>at both ends?"}
  Q -->|"Yes"| D["ArrayDeque"]
  Q -->|"No"| A["ArrayList"]
  A --> W["Contiguous array<br/>good cache locality"]
```

**3 points to say:**

1. **`ArrayList`**: `get(i)` **O(1)**, append **amortized O(1)**, **cache**-friendly.
2. **`LinkedList`**'s **O(1)** insert only holds once you are at the node; finding the position is still **O(n)**, and each node costs ~24–32 bytes.
3. Default to **`ArrayList`**; for adding/removing at both ends use **`ArrayDeque`**.

## 1. Why does `get(i)` differ?

- **Array**: elements sit next to each other, address = base + i × element size. One calculation, O(1).
- **Linked list**: no precomputed address, so you walk from the head (or tail) through each `next`, O(n).

## 2. How does `ArrayList` grow?

When the array is full it allocates one **about 1.5× larger** (`old + (old >> 1)`) and copies with `System.arraycopy`.

- Capacity grows geometrically, so the total copy cost over n adds is O(n): **each add is amortized O(1)**.
- `new ArrayList<>()` **allocates no array yet**; the first `add` allocates 10 slots.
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

## Follow-up questions

- **What about operations at both ends?** Since Java 21 (`SequencedCollection`) both have `addFirst`/`getLast`/`removeLast`. On `ArrayList` the tail is O(1) but the head is O(n) because the array shifts; `LinkedList` is O(1) at both ends because it implements `Deque`.
- **Singly vs doubly linked list?** Doubly adds `prev`, so removing a node you hold is O(1), at the cost of more memory.
- **How does a plain `int[]` differ from `ArrayList`?** Fixed size, keeps primitives, no boxing.
- **What does `list.remove(1)` remove on a `List<Integer>`?** The element at index 1; to remove the value 1 call `list.remove(Integer.valueOf(1))`.
- **Trap:** "`LinkedList` inserts in O(1), so middle inserts are faster." You must find the position first, which is O(n).
