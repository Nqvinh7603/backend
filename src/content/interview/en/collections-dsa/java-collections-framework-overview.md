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

The Collections Framework is the set of interfaces and classes in `java.util` for holding groups of objects, split into `List`, `Set`, `Queue` and `Map`. To choose one, look at the operation your code calls most.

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
3. Choose by the operation you call most.

## 1. When to use `List`, `Set`, `Map` and `Queue`

Read a file of 500 sign-up emails into a `List` and you keep the line order, can fetch line 10, and still have the duplicates. Pour it into a `Set` and each email is left only once.

To see how many people use each domain you need a `Map`, with the domain as key and the count as value. When it's time to send welcome mails, put the emails in a `Queue` and take them out one at a time, first in, first sent.

The usual classes for the four are `ArrayList`, `HashSet`, `HashMap` and `ArrayDeque`, in that order.

## 2. `Map` does not extend `Collection`

`List`, `Set` and `Queue` all extend `Collection`. `Map` holds key and value pairs, so it sits on its own branch, and the compiler stops you as soon as you pass it where a `Collection` is expected:

```java
List<String> names = new ArrayList<>();   // switching later changes one line
void process(Collection<?> c) { }
process(new HashMap<>());                 // compile error: Map is not a Collection
process(map.keySet());                    // fine
```

The first line declares the variable as `List` rather than `ArrayList`. The rest of the code only knows about `List`, so changing the class behind it doesn't ripple out.

## 3. Switch from `List` to `HashSet` for frequent `contains`

Filter out already-sent emails with `sentList.contains(email)` and every check searches the whole list. 500 new emails against 10,000 old ones can take up to 5 million comparisons. Make it a `HashSet` and each check is O(1) on average, so about 500 lookups.

If you only iterate or read by index, `ArrayList` is still the best fit. If you always need the smallest element first, use `PriorityQueue`.

## Follow-up questions

- **Why use it instead of arrays?** It grows by itself and has built-in find, remove and sort.
- **An unmodifiable list?** `List.of(...)` or `List.copyOf(...)`.
- **Trap:** Drawing `Map` under `Collection` gets the hierarchy wrong, and the next question is usually how to iterate a `Map`. Use `keySet()`, `values()` or `entrySet()`.
