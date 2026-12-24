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
  wrong:
    - "`HashMap` does not implement `Collection`, so the call does not compile. To walk the pairs, pass `map.entrySet()`."
    - "Java does not turn a map into its key set for you. You must pass `map.keySet()` yourself."
    - "No cast is involved: the compiler sees `HashMap` is not a `Collection` and stops at compile time."
---

## Short answer

The **Collections Framework** is the set of **interfaces and classes in `java.util`** for holding groups of objects: **`List`**, **`Set`**, **`Queue`**, **`Map`**. Choose by **the operation you call most**.

```mermaid
flowchart TD
  N["Most frequent operation?"] -->|"iterate, by index"| L["ArrayList"]
  N -->|"already there?"| S["HashSet"]
  N -->|"lookup by key, count"| M["HashMap"]
  N -->|"queue, stack"| D["ArrayDeque"]
  N -->|"smallest first"| P["PriorityQueue"]
```

**3 points to say:**

1. Code against interfaces, e.g. `List`.
2. `Map` is not a `Collection`.
3. Choose by operation, not by habit.

## 1. How do the four interfaces differ?

Like four ways of storing things: a numbered queue of people (`List`), a guest list with no duplicate names (`Set`), a take-a-number counter (`Queue`), a phone book name → number (`Map`).

| Interface | Trait | Common pick |
|---|---|---|
| `List` | ordered, indexed, duplicates ok | `ArrayList` |
| `Set` | no duplicates | `HashSet` |
| `Queue`/`Deque` | take in processing order | `ArrayDeque` |
| `Map` | key → value | `HashMap` |

## 2. Why code against interfaces?

```java
List<String> names = new ArrayList<>();   // switching later changes one line
void process(Collection<?> c) { }
process(new HashMap<>());                 // compile error: Map is not a Collection
process(map.keySet());                    // fine
```

## 3. How do you choose at work?

- Need an index and ordered iteration: `ArrayList`.
- "Is it there already?": `HashSet`.
- Look up by key: `HashMap`.
- Queue or stack: `ArrayDeque`.

## Follow-up questions

- **Why not just arrays?** It grows by itself and has built-in find, remove and sort.
- **An unmodifiable list?** `List.of(...)` or `List.copyOf(...)`.
- **Trap:** "`Map` extends `Collection`." `Map` is its own branch; to iterate use `keySet()`, `values()` or `entrySet()`.
