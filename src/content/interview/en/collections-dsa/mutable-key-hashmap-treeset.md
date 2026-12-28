---
title: "What happens if you mutate an object used as a HashMap key or stored in a TreeSet?"
level: mid
access: pro
order: 330
subtopic: hashmap-inside
tier: extended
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
  wrong:
    - "The map does hold a reference to `p`, but `get` goes by hash first. The new hash points to another bucket and misses the entry."
    - "`HashMap` cannot tell a key changed, so nothing is thrown. CME only comes from iterators when entries are added or removed."
    - "The map does not watch a key's fields; the entry stays in the bucket computed from the old hash."
---

## Short answer

`HashMap` and `TreeSet` place an element once, when it is added. Change a field used by `hashCode` or `compareTo` and later lookups go to the wrong place, with no exception.

```mermaid
flowchart TD
  P["put(key 'A')"] --> BA["entry in bucket of 'A'"]
  S["change key to 'B'"] --> G["get(key) looks in bucket of 'B'"]
  G --> N["not found → null"]
  BA -.-> L["entry stuck: memory leak"]
```

**3 points to say:**

1. `get` returns `null`, `remove` fails.
2. The entry stays: a memory leak.
3. Keys must be immutable: `String`, `record`.

## 1. `contains` returns `false` while the `Point` is still in the set

`set.add(p)` computes the hash from (1, 2), picks a bucket and stores that hash in the node. The line `p.x = 9` changes only the object; the set never hears about it.

```java
Set<Point> set = new HashSet<>();
Point p = new Point(1, 2);
set.add(p);
p.x = 9;                 // change a field hashCode uses
set.contains(p);         // false
set.remove(p);           // false, the element still takes space
```

`contains` computes the hash from (9, 2), so it usually looks in another bucket. Even if it lands in the old one, the hash stored in the node doesn't match. `set.size()` is still 1. In a `HashMap`, `get` and `remove` fail the same way.

## 2. `TreeSet` takes the wrong branch once the compared value changes

A `TreeSet` holds 10, 20, 30 with 20 at the root. Change the object 10 to 40 and it stays to the left of 20. Look for 40 and the tree compares with 20, goes right, passes 30, runs out of nodes and returns `false`. Iterating gives 40, 20, 30, out of order.

## 3. Use immutable keys, or take the element out before changing it

`String`, `Integer` and a `record` with immutable fields all work as keys. If a value has to change, `remove` the element first, modify it, then add it back.

A JPA entity whose id the database generates has the same problem if `hashCode` uses the id: it is `null` before saving and set afterwards, so the hash changes. Using the id itself as the key, once the entity is saved, is safer.

## Follow-up questions

- **Symptoms in production?** Memory slowly grows, the cache misses although the data is there.
- **Is a `record` safe?** Yes, if the fields inside are immutable too; a `record` holding a modifiable `List` still breaks.
- **Trap:** Don't wait for an exception to tell you a key was changed. The map just returns `null`, so the bug is easily mistaken for missing data.
