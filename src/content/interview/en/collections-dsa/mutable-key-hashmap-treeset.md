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

An element's position is **fixed at insertion** by `hashCode` (`HashMap`) or `compareTo` (`TreeSet`). Change a field used for hashing and the element is **lost in the wrong place**, with **no error at all**.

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

## 1. What does the breakage look like?

Like storing a shirt in a drawer labelled "red shirt", then dyeing it blue: you look in the "blue shirt" drawer and find nothing, while the shirt still sits in the old drawer.

```java
Set<Point> set = new HashSet<>();
Point p = new Point(1, 2);
set.add(p);
p.x = 9;                 // change a field hashCode uses
set.contains(p);         // false
set.remove(p);           // false, the element still takes space
```

## 2. What about `TreeSet`?

The tree is ordered by the old value; changing a field used in `compareTo` breaks the order, so searches take the wrong branch and return wrong answers.

## 3. How do you prevent it?

- Use immutable keys: `String`, `Integer`, a `record` with fixed fields.
- Need a change: **remove → modify → put** again.
- Don't use a JPA entity whose id the database generates as a key.

## Follow-up questions

- **Symptoms in production?** Memory slowly grows, the cache misses although the data is there.
- **Is a `record` safe?** Yes, if the fields inside are immutable too.
- **Trap:** "Changing a key throws an exception." Nothing is thrown, which makes it very hard to spot.
