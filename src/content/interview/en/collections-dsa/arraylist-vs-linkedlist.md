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

`ArrayList` is one contiguous array, so `get(i)` is O(1). `LinkedList` is a set of nodes pointing at each other, and `get(i)` has to walk them, which is O(n). At work you almost always pick `ArrayList`.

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

## 1. `get(i)`: O(1) on `ArrayList`, O(n) on `LinkedList`

Call `get(500_000)` on a million-element list. `ArrayList` takes the start of the array, adds 500,000 × the slot size and reads that address. `LinkedList` follows close to half a million nodes from the nearer end.

That is why a `for (int i = 0; …)` loop calling `list.get(i)` on a `LinkedList` becomes O(n²). With a for-each, the iterator remembers where it stands and the whole pass is O(n).

## 2. Inserting in the middle is O(n) for both

Linking a new node into a `LinkedList` takes O(1), but `add(500_000, x)` has to reach the spot first, and that walk is O(n). `ArrayList` gets there at once, then shifts the half million elements behind it one slot to the right.

Both are O(n), yet `ArrayList` is usually faster. It moves one contiguous block with `System.arraycopy`, which CPUs do very quickly. `LinkedList` nodes are scattered over the heap, so each step may wait for RAM.

## 3. When to use `LinkedList`

Adding at the end is a draw: O(1) for `LinkedList`, and O(1) for `ArrayList` once the occasional resize is averaged in. On memory `LinkedList` loses, at about 24–32 bytes of node per element against 4–8 bytes.

For adding and removing at both ends, `ArrayDeque` does the job and is lighter. `LinkedList` only earns its place when an iterator already stands in the middle and you insert or remove right there.

## Follow-up questions

- **How does `ArrayList` grow?** When full it allocates an array about 1.5 times bigger and copies; spread over many adds, each add is O(1).
- **What does `list.remove(1)` remove on a `List<Integer>`?** The element at index 1; to remove the value 1 call `remove(Integer.valueOf(1))`.
- **Trap:** Picking `LinkedList` because inserts are said to be O(1) usually makes the code slower. That figure leaves out the walk to the position.
