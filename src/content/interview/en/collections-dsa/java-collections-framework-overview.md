---
title: "What is in the Java Collections Framework? How do List, Set, Map and Queue differ?"
level: junior
access: free
order: 110
subtopic: choose-collection
tags: [collections, list, set, map, queue]
posts: [java-collections-list-set-map, java-collections-ben-trong-jdk]
related: [arraylist-vs-linkedlist, hash-linked-tree-set-map-choice, stack-queue-arraydeque, array-vs-arraylist]
quiz:
  question: "You write `void process(Collection<?> c)` and pass it a `HashMap`. What happens?"
  options:
    - "It runs, and the method iterates over the key–value pairs"
    - "Compile error: a `Map` is not a `Collection`"
    - "It runs, and the method iterates over the keys only"
    - "It compiles but throws `ClassCastException` at runtime"
  answer: 1
  why: "`Map` is a separate branch and does not extend `Collection`; pass `keySet()`, `values()` or `entrySet()` to iterate. Types are checked at compile time, so the error never waits for runtime."
---

## Short answer

The **Collections Framework** is the set of **interfaces + classes in `java.util`** for holding groups of objects: **`List`** (ordered, duplicates allowed), **`Set`** (no duplicates), **`Queue`/`Deque`** (processing order), **`Map`** (key → value). Choose by the **most frequent operation**.

```mermaid
flowchart TD
  N["Most frequent operation?"] -->|"iterate, by index"| L["ArrayList"]
  N -->|"already there?"| S["HashSet"]
  N -->|"lookup by key, count"| M["HashMap"]
  N -->|"queue, stack"| D["ArrayDeque"]
  N -->|"smallest first"| P["PriorityQueue"]
```

**3 points to say:**

1. Framework = **interfaces + implementations** in `java.util`; code **against the interface**.
2. **`List`** has indexes, **`Set`** has no duplicates, **`Queue`** serves in processing order, **`Map`** is key → value and **not a `Collection`**.
3. Choose by the **most frequent operation**, not by habit.

## 1. Why use it instead of arrays?

- **Arrays** have a fixed size, no helper methods, and you hand-write search/remove/sort.
- **Collections** grow on their own and come with `add`, `remove`, `contains`, sorting and iteration.
- Code written against the **interface** (`List<User>`) can switch implementation (`ArrayList` → `LinkedList`) without touching the callers.

## 2. What does the hierarchy look like?

```text
Iterable
└── Collection
    ├── List   → ArrayList, LinkedList
    ├── Set    → HashSet, LinkedHashSet, TreeSet
    └── Queue  → ArrayDeque, PriorityQueue, LinkedList
Map (separate branch) → HashMap, LinkedHashMap, TreeMap
```

Java 21 added **`SequencedCollection`/`SequencedMap`** for types with a defined order: `getFirst()`, `getLast()`, `reversed()`.

## 3. How do the four interfaces differ?

| Interface | Order | Duplicates | Access | Default implementation |
|---|---|---|---|---|
| `List` | by position | allowed | by index | `ArrayList` |
| `Set` | depends on implementation | no | `contains` | `HashSet` |
| `Queue`/`Deque` | FIFO, LIFO or priority | allowed | head/tail | `ArrayDeque`, `PriorityQueue` |
| `Map` | depends on implementation | keys unique | by key | `HashMap` |

## 4. How do you choose at work?

- **A list to display or iterate**: `ArrayList`.
- **Checking "seen it already?" many times**: `HashSet`, not `list.contains` inside a loop.
- **Lookup by id, counting frequencies**: `HashMap`.
- **Queue, stack**: `ArrayDeque`; **smallest element first**: `PriorityQueue`.
- **Insertion order or key order needed**: `LinkedHashMap` / `TreeMap`.

## Follow-up questions

- **`Collection` vs `Collections`?** `Collection` is the root interface; `Collections` is a utility class (`sort`, `unmodifiableList`, `synchronizedMap`…).
- **`List.of` vs `Arrays.asList`?** `List.of` is immutable and rejects `null`; `Arrays.asList` is fixed-size but allows `set`, which writes through to the backing array.
- **Need a collection for many threads?** Use `java.util.concurrent` (`ConcurrentHashMap`, `CopyOnWriteArrayList`, `BlockingQueue`), not `Vector`/`Hashtable`.
- **Trap:** "A `Set` has no order." `HashSet` guarantees no order, but `LinkedHashSet` keeps insertion order and `TreeSet` is always sorted.

::::deep[Legacy classes, streams and immutable collections]
- `Vector`, `Stack` and `Hashtable` date from Java 1.0, before the framework arrived in Java 1.2; every method is `synchronized`. New code uses `ArrayList`, `ArrayDeque`, `HashMap` or the concurrent versions.
- `stream().toList()` (Java 16+) returns an unmodifiable list; `Collectors.toList()` currently returns an `ArrayList`, but the spec doesn't promise that.
- `List.copyOf`, `Set.copyOf` and `Map.copyOf` create truly immutable copies; `Collections.unmodifiableList` is only a view, so it changes when the source list changes.
::::
