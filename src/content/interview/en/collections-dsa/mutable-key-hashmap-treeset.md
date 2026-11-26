---
title: "What happens if you mutate an object used as a HashMap key or stored in a TreeSet?"
level: senior
access: pro
order: 230
tags: [collections, immutability, hashmap]
posts: [java-collections-ben-trong-jdk, treemap-comparator-va-iterator]
related: [equals-hashcode-contract, hashmap-internals, comparator-contract-pitfalls]
---

## Short answer

A collection places an element based on its value at **insertion** time: a bucket by `hashCode` in a `HashMap`, a position in the tree by `compareTo` in a `TreeSet`. Mutating a field that feeds the hash or comparison leaves the element "misplaced": `get`/`contains` search the wrong bucket or branch and return `null`/`false`, `remove` fails, and the element still occupies memory — an easy memory leak. No exception tells you anything is wrong.

## Deep dive

```java
class Key { String code; /* equals/hashCode on code */ }
Map<Key, String> map = new HashMap<>();
Key k = new Key("A");
map.put(k, "value");
k.code = "B";              // hashCode changes
map.get(k);                // null — searches the bucket for "B"
map.get(new Key("A"));     // null — right bucket, but equals fails
map.size();                // 1 — the entry is still there, unreachable
```

With `TreeSet`/`TreeMap`, the red-black tree assumes the order between nodes never changes. Mutating a key breaks its invariants: lookups go down the wrong branch, duplicates can get in, and later operations give undefined results.

### Prevention

- Keys should be **immutable**: `String`, `Long`, `UUID`, a `record` with final fields of immutable types.
- Base `equals`/`hashCode`/`compareTo` only on fields that never change (business key, ID).
- Need to change a key? `remove` with the old value → modify → `put` again.
- JPA entities in a `HashSet`: a `hashCode` based on a generated `id` changes after `persist`, causing exactly this bug; use a natural key or a constant per-class `hashCode`.
- Make defensive copies when accepting mutable keys (`Date`, `List`) from outside.

### Symptoms in production

A local cache that keeps growing despite a low hit rate, a `Set` claiming it doesn't contain what you just added, `remove` returning `false` for no obvious reason. A heap dump shows many entries with "identical" keys.

## Tips & follow-ups

- Follow-up: why is `String` a good key? It's immutable and caches its `hashCode` after the first computation.
- Bonus point: point to `record` (Java 16+) as the quickest way to get a correct key.
- **Common misconception:** only `HashMap` is affected. `TreeMap`, `TreeSet`, `HashSet` and `PriorityQueue` all break when an element is mutated after insertion.
