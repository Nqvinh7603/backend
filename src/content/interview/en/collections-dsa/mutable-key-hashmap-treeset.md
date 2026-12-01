---
title: "What happens if you mutate an object used as a HashMap key or stored in a TreeSet?"
level: mid
access: pro
order: 330
subtopic: hashmap-inside
tags: [collections, immutability, hashmap]
posts: [java-collections-ben-trong-jdk, treemap-comparator-va-iterator]
related: [equals-hashcode-contract, hashmap-internals, comparator-contract-pitfalls]
quiz:
  question: "You use object `p` as a `HashMap` key, then change a field that `hashCode()` uses. What does `map.get(p)` return?"
  options:
    - "The old value, since the map holds a reference to `p` itself"
    - "Usually `null`, even though the entry is still in the map"
    - "A `ConcurrentModificationException`, since the key was modified"
    - "The old value, since the map rehashes the entry when the field changes"
  answer: 1
  why: "The bucket is fixed by the hash at `put` time; the new hash points elsewhere, so nothing is found and no exception warns you. The entry stays there taking memory: a memory leak."
---

## Short answer

An element's position is **fixed at insertion** by `hashCode` (`HashMap`) or `compareTo` (`TreeSet`). Change a field used for hashing or comparison and the element is **misplaced**, with **no exception to warn you**.

```mermaid
flowchart TD
  P["put(key 'A')"] --> BA["entry in bucket of 'A'"]
  S["change key to 'B'"] --> G["get(key) looks in bucket of 'B'"]
  G --> N["not found → null"]
  BA -.-> L["entry stuck: memory leak"]
```

**3 points to say:**

1. `get`/`contains` return **`null`/`false`**, and `remove` can't delete it.
2. The entry stays in the map and keeps its memory: **a memory leak**.
3. Keys must be **immutable** (`String`, `record`); to change one, **remove → modify → put**.

## 1. What does the breakage look like?

```java
class Key { String code; /* equals/hashCode on code */ }
Map<Key, String> map = new HashMap<>();
Key k = new Key("A");
map.put(k, "value");
k.code = "B";              // hashCode changes
map.get(k);                // null (looks in "B"'s bucket)
map.get(new Key("A"));     // null (right bucket, but equals fails)
map.size();                // 1 (the entry is still there, unreachable)
```

## 2. What about `TreeSet`/`TreeMap`?

A red-black tree assumes **the order between nodes never changes**. Changing a key breaks its invariants:
- searches take the wrong branch;
- duplicates can be added;
- later operations give undefined results.

`HashSet` and `PriorityQueue` break the same way.

## 3. How do you prevent it?

- **Immutable keys**: `String`, `Long`, `UUID`, `record`s with final fields of immutable types.
- **`equals`/`hashCode`/`compareTo`** based only on fields that never change (business key, ID).
- **To change a key**: `remove` with the old value → modify → `put` again.
- **JPA entities in a `HashSet`**: a `hashCode` on a generated `id` changes after `persist`, causing exactly this bug; use a natural key or a per-class constant `hashCode`.
- **Defensive copies** when accepting mutable keys (`Date`, `List`) from outside.

## 4. What are the production symptoms?

- A local cache that **keeps growing** despite a low hit rate.
- A `Set` saying it **doesn't contain** an element you just added.
- `remove` returning `false` for no obvious reason.
- A heap dump with many entries whose keys look "identical".

## Follow-up questions

- **Why is `String` a good key?** It is immutable and caches its `hashCode` after the first computation.
- **The quickest way to get a correct key?** A `record` (Java 16+) with immutable components.
- **Trap:** "Only `HashMap` is affected." `TreeMap`, `TreeSet`, `HashSet` and `PriorityQueue` all break when an element is modified after insertion.
