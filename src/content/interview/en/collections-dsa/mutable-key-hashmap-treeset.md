---
title: "What happens if you mutate an object used as a HashMap key or stored in a TreeSet?"
level: senior
access: pro
order: 430
subtopic: hashmap-inside
tags: [collections, immutability, hashmap]
posts: [java-collections-ben-trong-jdk, treemap-comparator-va-iterator]
related: [equals-hashcode-contract, hashmap-internals, comparator-contract-pitfalls]
---

## Short answer

Collections place elements by their value **at insertion time**: the bucket by `hashCode` in a `HashMap`, the tree position by `compareTo` in a `TreeSet`. Changing a field used in hashing or comparison leaves the element **"misplaced"**: `get`/`contains` return `null`/`false`, `remove` can't delete it, and it still takes memory, **easily becoming a memory leak**. **No exception warns you.**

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

## Summary

- An element's position is fixed at insertion by hash/compare.
- Changing a field used in hash/compare misplaces it, with no exception.
- Results: `get` returns null, `remove` fails, memory leaks.
- Keys must be immutable; to change one, remove → modify → put.

## Follow-up questions

- **Why is `String` a good key?** It is immutable and caches its `hashCode` after the first computation.
- **The quickest way to get a correct key?** A `record` (Java 16+) with immutable components.
- **Trap:** "Only `HashMap` is affected." `TreeMap`, `TreeSet`, `HashSet` and `PriorityQueue` all break when an element is modified after insertion.
