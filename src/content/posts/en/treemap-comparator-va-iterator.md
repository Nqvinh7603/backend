---
title: "Java Collections: TreeSet, TreeMap, Comparator and iterators"
description: "Ordered data in Java: TreeSet/TreeMap and NavigableMap for nearest-key and range queries; Comparable and Comparator; Iterator, ListIterator, fail-fast and concurrent iterators; plus Lab 09 with a full solution."
date: 2026-11-17
area: dsa
level: mid
kind: concept
series: backend-fundamentals
tags: [treemap, navigablemap, comparator, comparable, fail-fast-iterator, listiterator]
---

> **Data structures** series: [1. Arrays, linked lists, stacks, queues](/en/posts/cau-truc-du-lieu) · [2. List, Set, Map](/en/posts/java-collections-list-set-map) · **3. TreeMap, Comparator, iterators** · [4. Inside ArrayList and HashMap](/en/posts/java-collections-ben-trong-jdk)

[Part 2](/en/posts/java-collections-list-set-map) stopped at `HashSet` and `HashMap`: fast, but unordered. This part is about **ordered** data: `TreeSet`, `TreeMap` and the nearest-key and range queries of `NavigableMap`; defining an order with `Comparable` and `Comparator`; and iterating safely with `Iterator` and `ListIterator`, including why an iterator throws `ConcurrentModificationException`. It ends with Lab 09: managing club members with all five kinds of collection, with a solution I actually ran.

Read part 2 first (List, Set, Map, `equals`/`hashCode`).

## 1. TreeSet, TreeMap and NavigableMap

`TreeMap` is a red-black tree (a self-balancing binary search tree) ordered by key; `TreeSet` is really a `TreeMap` that only uses the keys. Every `add`/`get`/`remove`/`contains` is **O(log n)**, and iteration always comes out in ascending order. The order comes from the elements' `compareTo` (*natural ordering*, so the elements must implement `Comparable`) or from a `Comparator` passed to the constructor.

:::pitfall[TreeSet/TreeMap decide duplicates with `compareTo`, not `equals`]{level=mid}
`TreeSet` and `TreeMap` never call `equals` or `hashCode`. Two elements with `compare(a, b) == 0` count as **one**, and the second is silently dropped (`add` returns `false`, `put` overwrites the value).

```java
record Member(int id, String name, int age) implements Comparable<Member> {
    public int compareTo(Member o) {                 // by age, then by name
        int c = Integer.compare(age, o.age);
        return c != 0 ? c : name.compareTo(o.name);
    }
}
Set<Member> ranking = new TreeSet<>();
ranking.add(new Member(1, "An", 20));
ranking.add(new Member(2, "An", 20));   // different id, but compareTo == 0
ranking.size();                         // 1: a member is gone
```

With the same data, a `HashSet` keeps both (a record's `equals` compares every component). The fix: add a tie-breaking key at the end of the comparison chain, e.g. `.thenComparingInt(Member::id)`. Similar cases: `String.CASE_INSENSITIVE_ORDER` merges `"Java"` and `"JAVA"`, and `BigDecimal` treats `1.0` and `1.00` as one.
:::

`TreeMap` implements `NavigableMap`, and that is the real reason to choose it: "nearest" and "range" queries that a `HashMap` simply can't answer.

```java
// Membership tier by total spend: each key is the threshold where a tier starts
NavigableMap<BigDecimal, String> tiers = new TreeMap<>();
tiers.put(BigDecimal.ZERO, "STANDARD");
tiers.put(new BigDecimal("5000000"), "SILVER");
tiers.put(new BigDecimal("20000000"), "GOLD");

tiers.floorEntry(new BigDecimal("7500000")).getValue();   // "SILVER": the largest key <= 7,500,000

// Events keyed by timestamp: fetch the ones inside a time window
NavigableMap<Long, String> events = new TreeMap<>();
events.subMap(from, true, to, false);   // [from, to)
events.headMap(t);                      // every key < t
events.tailMap(t, true);                // every key >= t
```

| Method | Returns |
| --- | --- |
| `floorKey(k)` / `ceilingKey(k)` | the largest key ≤ k / the smallest key ≥ k (`null` if none) |
| `lowerKey(k)` / `higherKey(k)` | the largest key < k / the smallest key > k |
| `firstEntry()` / `lastEntry()` | the smallest / largest entry |
| `pollFirstEntry()` / `pollLastEntry()` | removes and returns the smallest / largest entry |
| `headMap`, `tailMap`, `subMap` | range *views*; changing a view changes the backing map |
| `descendingMap()` | a reverse-order view |

`TreeSet` has the matching set: `floor`, `ceiling`, `lower`, `higher`, `headSet`, `tailSet`, `subSet`, `pollFirst`.

About `null`: `HashMap` allows one `null` key and `HashSet` one `null` element. `TreeMap`/`TreeSet` with natural ordering throw `NullPointerException` on a `null` key (they have to call `compareTo`); they accept `null` only if the Comparator handles it, e.g. `Comparator.nullsFirst(...)`. `ConcurrentHashMap` forbids `null` for both keys and values.

:::tradeoff[HashMap, LinkedHashMap or TreeMap]{level=mid}
| | `HashMap` | `LinkedHashMap` | `TreeMap` |
| --- | --- | --- | --- |
| Iteration order | Not guaranteed | Insertion order (or access order) | Ascending by key |
| `get`/`put` | O(1) average | O(1) average | O(log n) |
| `null` key | One | One | No (natural ordering) |
| Range / nearest queries | No | No | Yes (`floor`, `subMap`...) |
| Memory per entry | Least | Two extra pointers | Tree node: 3 pointers + a color |

- Default to `HashMap`.
- Need stable insertion-order output (JSON, reports) or an LRU cache: `LinkedHashMap`.
- Need key order or range/nearest queries: `TreeMap`. If you only need sorted output once at the end, a `HashMap` plus sorting its entries is usually cheaper than keeping a tree for the map's whole life.
- Multiple threads: `ConcurrentHashMap`, or `ConcurrentSkipListMap` when you need both ordering and concurrency.
:::

## 2. Comparable and Comparator

- **`Comparable<T>`** (`compareTo`) defines the **natural ordering** inside the class itself. A class gets exactly **one**. Examples: `String` alphabetically, `Integer` by value, `LocalDate` chronologically.
- **`Comparator<T>`** (`compare`) is an **external** ordering. You can write as many as you like, including for classes you can't modify (library classes).

```java
// Natural ordering: lives inside the class
record Version(int major, int minor) implements Comparable<Version> {
    public int compareTo(Version o) {
        return Comparator.comparingInt(Version::major).thenComparingInt(Version::minor).compare(this, o);
    }
}

// External orderings: one per screen or use case
Comparator<Member> byAgeThenName = Comparator.comparingInt(Member::age)
        .thenComparing(Member::name)
        .thenComparingInt(Member::id);                      // final tie-breaker
Comparator<Product> byPriceDescNullsLast =
        Comparator.comparing(Product::price, Comparator.nullsLast(Comparator.reverseOrder()));
members.sort(byAgeThenName);
```

How to choose: if the class has one "obvious" order everyone agrees on (numbers, dates, versions), implement `Comparable`. If the order depends on the business rule or the screen (by price, by name, by score), use a `Comparator` and keep it out of `compareTo`.

The Javadoc recommends that the natural ordering be **consistent with `equals`**: `a.compareTo(b) == 0` exactly when `a.equals(b)`. Break that and `TreeSet` and `HashSet` give different answers for the same data (like the `Member` example in section 1). The traps of writing comparators (subtraction overflow, contract violations, `null`) are in [Merge sort, quicksort and how Java sorts](/en/posts/thuat-toan-co-ban-phan-2).

## 3. Iterator, ListIterator and fail-fast

`Iterator` works on every `Collection` (`hasNext`, `next`, `remove`). `ListIterator` exists only for `List` and does more: it moves in both directions, knows its position, and can add or replace elements right where it stands.

```java
List<Integer> nums = new ArrayList<>(List.of(10, 20, 30));
ListIterator<Integer> it = nums.listIterator();
while (it.hasNext()) {
    int v = it.next();
    if (v == 20) it.add(25);      // inserts right after 20 without breaking the loop
    if (v == 30) it.set(31);      // replaces the element just returned by next()
}
// nums = [10, 20, 25, 31]
while (it.hasPrevious()) {        // walk back: 31, 25, 20, 10
    System.out.println(it.previousIndex() + ": " + it.previous());
}
```

Iterators of `ArrayList`, `HashMap` and friends are **fail-fast**: the collection keeps a `modCount` counter, the iterator remembers its value at creation and checks it on every `next()`. If the collection is structurally modified by anything other than that iterator, `next()` throws `ConcurrentModificationException`. It is a **best-effort** bug detector, not a synchronization mechanism.

:::tradeoff[Fail-fast, weakly consistent or snapshot iterators]{level=mid}
| Kind | Examples | Modified during iteration | Cost |
| --- | --- | --- | --- |
| Fail-fast | `ArrayList`, `HashMap`, `HashSet` | Throws `ConcurrentModificationException` (best effort) | Nothing extra |
| Weakly consistent | `ConcurrentHashMap`, `ConcurrentLinkedQueue`, `ConcurrentSkipListMap` | Never throws; may or may not reflect changes made after the iterator was created; never returns an element twice | More complex concurrent data structures |
| Snapshot (copy-on-write) | `CopyOnWriteArrayList`, `CopyOnWriteArraySet` | Never throws; iterates over a snapshot taken at creation and doesn't see changes; `iterator.remove()` throws `UnsupportedOperationException` | Every write copies the whole array: O(n) |

- Single thread, need to remove while iterating: `iterator.remove()` or `removeIf` on a regular collection is enough.
- Many threads, mixed reads and writes: `ConcurrentHashMap`. Iteration isn't a point-in-time snapshot, so a `size()` or a sum taken during writes is only an estimate.
- Reads vastly outnumber writes (listener lists, configuration): `CopyOnWriteArrayList`. Use it with frequent writes and you burn CPU and produce garbage.
- People often call the last two kinds "fail-safe", but that term isn't in the Javadoc; the Javadoc says "weakly consistent" and "snapshot".
:::

:::til[Removing the second-to-last element in a for-each doesn't throw `ConcurrentModificationException`]{level=senior}
```java
List<String> l = new ArrayList<>(List.of("a", "b", "c"));
for (String s : l) if (s.equals("b")) l.remove(s);   // no exception, l = [a, c]
```

A for-each calls `hasNext()` before `next()`. `ArrayList`'s iterator implements `hasNext()` as `cursor != size`. After removing `"b"`, `cursor = 2` and `size = 2`, so `hasNext()` returns `false` and the loop ends before `next()` gets a chance to check `modCount`. The element `"c"` is **never visited**. Remove `"a"` instead and you do get a CME. That's why fail-fast is only best effort: the absence of an exception doesn't prove the code is correct.
:::

## Exercises

### Exercise 1: Lab 09: managing club members

Task (paraphrased): a `Member` class with `id`, `name`, `age`, whose natural order is **age ascending, then name** for equal ages. Then:

1. `ArrayList<Member>`: add 5 members and print them.
2. `HashSet<Integer>`: add the members' IDs, try adding a duplicate ID, print the IDs.
3. `TreeSet<Member>`: add the members to get a ranking by age and print it.
4. `HashMap<Integer, Integer>`: bonus points by ID for 3 members, add 10 points to member 1 **if present**, print.
5. `TreeMap<Integer, String>`: ID → name for every member, print it and look at the key order.

```java
import java.util.*;

public class MemberLab {

    // record: immutable, equals/hashCode/toString generated from all three fields
    record Member(int id, String name, int age) implements Comparable<Member> {
        private static final Comparator<Member> ORDER = Comparator
                .comparingInt(Member::age)
                .thenComparing(Member::name)
                .thenComparingInt(Member::id);          // final tie-breaker

        Member {
            if (id <= 0) throw new IllegalArgumentException("id must be > 0");
            Objects.requireNonNull(name, "name");
            if (age < 0) throw new IllegalArgumentException("age must be >= 0");
        }

        @Override
        public int compareTo(Member other) {
            return ORDER.compare(this, other);
        }
    }

    public static void main(String[] args) {
        // 1. Sign-up list: keeps insertion order, allows duplicates
        List<Member> members = new ArrayList<>(List.of(
                new Member(3, "Chi", 22),
                new Member(1, "An", 25),
                new Member(5, "Binh", 22),
                new Member(2, "Dung", 30),
                new Member(4, "An", 25)));               // same name and age as id 1
        System.out.println("Registered: " + members);

        // 2. Unique IDs: Integer already has equals/hashCode
        Set<Integer> memberIds = new HashSet<>();
        for (Member m : members) memberIds.add(m.id());
        boolean added = memberIds.add(1);                // duplicate ID
        System.out.println("Add duplicate id 1 -> " + added + ", ids = " + memberIds);

        // 3. Ranking by age, then name, then id
        NavigableSet<Member> ranked = new TreeSet<>(members);
        System.out.println("Ranked:");
        ranked.forEach(m -> System.out.println("  " + m));
        System.out.println("Ranked size = " + ranked.size() + " (list size = " + members.size() + ")");

        // 4a. Bonus points: id -> points
        Map<Integer, Integer> pointMap = new HashMap<>();
        pointMap.put(1, 50);
        pointMap.put(3, 20);
        pointMap.put(5, 70);
        pointMap.computeIfPresent(1, (id, p) -> p + 10);   // only adds if id 1 exists
        pointMap.computeIfPresent(9, (id, p) -> p + 10);   // id 9 is absent: no-op
        System.out.println("Points: " + pointMap);

        // 4b. id -> name, always iterated by ascending id
        NavigableMap<Integer, String> idNameMap = new TreeMap<>();
        for (Member m : members) idNameMap.put(m.id(), m.name());
        System.out.println("Id -> name: " + idNameMap);
        System.out.println("First id >= 3: " + idNameMap.ceilingEntry(3));

        // Experiment: drop the id tie-breaker and the TreeSet swallows a member
        Comparator<Member> byAgeThenName = Comparator.comparingInt(Member::age).thenComparing(Member::name);
        Set<Member> lossy = new TreeSet<>(byAgeThenName);
        lossy.addAll(members);
        System.out.println("Without id tie-breaker: size = " + lossy.size());
    }
}
```

Output on JDK 21:

```text
Registered: [Member[id=3, name=Chi, age=22], Member[id=1, name=An, age=25], Member[id=5, name=Binh, age=22], Member[id=2, name=Dung, age=30], Member[id=4, name=An, age=25]]
Add duplicate id 1 -> false, ids = [1, 2, 3, 4, 5]
Ranked:
  Member[id=5, name=Binh, age=22]
  Member[id=3, name=Chi, age=22]
  Member[id=1, name=An, age=25]
  Member[id=4, name=An, age=25]
  Member[id=2, name=Dung, age=30]
Ranked size = 5 (list size = 5)
Points: {1=60, 3=20, 5=70}
Id -> name: {1=An, 2=Dung, 3=Chi, 4=An, 5=Binh}
First id >= 3: 3=Chi
Without id tie-breaker: size = 4
```

Notes:

- **`HashSet<Integer>` needs no custom `equals`/`hashCode`.** The task hints that you have to write them, but `Integer` already has both. You only need to care when you put `Member` itself into a `HashSet`, and the record generates them for you.
- **"Age, then name" as stated loses data.** Two different members (IDs 1 and 4) both named "An" and aged 25 have `compareTo == 0`, so the `TreeSet` keeps one and silently drops the other: the last line of the output shows a size of 4. The task never mentions this. The solution adds `id` as a final tie-breaker, which also makes the ordering consistent with the record's `equals` (equal by `compareTo` exactly when all three fields match).
- **"Add 10 points if present"** is precisely what `computeIfPresent` does: one lookup, no `containsKey` + `get` + `put`. For "create with 10 points if absent", use `merge(1, 10, Integer::sum)`.
- The `TreeMap` always prints in ascending ID order even though IDs were added as 3, 1, 5, 2, 4. A `HashMap` with small `Integer` keys may *look* ordered too, but that's a coincidence (an `Integer`'s hash is its own value); don't rely on it.
- Declare `NavigableSet`/`NavigableMap` rather than `Set`/`Map` when you need `ceilingEntry`, `headSet` and friends.

What a senior would improve:

- Keep `Member` **immutable** (a record, no setters). The task asks for setters, but changing the `age` of an element already inside a `TreeSet` corrupts the tree (the element sits in the wrong place and `contains` returns `false`), exactly like mutating a `HashMap` key.
- Don't bake "by age" into `compareTo` if it's just one screen's ordering. A more sensible natural order for members is by `id`; the ranking uses its own `Comparator` (section 2).
- If several threads add points concurrently, `HashMap` isn't safe: use `ConcurrentHashMap.merge`, or better, let the database do it (`UPDATE ... SET points = points + 10`).

## Interview questions

### Junior

:::interview[What's the difference between Comparable and Comparator, and when do you use each?]{level=junior}
`Comparable` (`compareTo`) is the natural ordering inside the class, one per class, as in `String`, `Integer` or `LocalDate`. `Comparator` (`compare`) is an external ordering; you can have many, and they work for classes you can't modify. Implement `Comparable` for an obvious order; use `Comparator.comparing(...).thenComparing(...)` for orders that depend on the business rule or the screen.
:::

:::interview[How is `TreeMap` different from `HashMap`, and when do you pick `TreeMap`?]{level=junior}
`HashMap` is a hash table: O(1) average `get`/`put`, no ordering, one `null` key allowed. `TreeMap` is a red-black tree: O(log n), always iterates in ascending key order, compares keys with `compareTo`/a comparator (natural ordering rejects a `null` key), and offers `NavigableMap` queries such as `floorEntry`, `ceilingKey`, `subMap` and `headMap`. Pick `TreeMap` when you need keys sorted or questions like "nearest key" or "keys in a range", for example tiers by spending or events in a time window; otherwise use `HashMap`.
:::

### Mid

:::interview[You add two different objects to a `TreeSet`, yet `size()` is 1. Why?]{level=mid}
`TreeSet`/`TreeMap` detect duplicates with `compareTo` or the Comparator; they never call `equals`/`hashCode`. If the ordering compares only some fields (say age, then name), two objects with different ids but the same age and name compare as `0`, and the second is silently dropped. Fix it by adding a final tie-breaker (`thenComparingInt(Member::id)`) so the ordering is consistent with `equals`.
:::

:::interview[What's the difference between fail-fast and fail-safe iterators?]{level=mid}
Fail-fast iterators (`ArrayList`, `HashMap`) check `modCount` and throw `ConcurrentModificationException` when the collection is changed other than through the iterator; it's best effort only. "Fail-safe" is an informal name for two kinds: weakly consistent (`ConcurrentHashMap`: never throws, may or may not see newer changes) and snapshot (`CopyOnWriteArrayList`: iterates over a copy, every write copies the whole array). Choose by read/write ratio and whether multiple threads are involved.
:::

### Senior

:::interview[Removing the second-to-last element of an `ArrayList` inside a for-each doesn't throw `ConcurrentModificationException`. Why?]{level=senior}
A for-each calls `hasNext()` before `next()`, and the `ArrayList` iterator's `hasNext()` is just `cursor != size`. Removing the second-to-last element shrinks `size` to exactly `cursor`, so `hasNext()` returns `false` and the loop stops before `next()` can check `modCount`. No exception, but the last element is skipped. The lesson: fail-fast is best effort; use `iterator.remove()` or `removeIf`.
:::

:::interview[What happens if you mutate an element that's inside a `TreeSet`, or a `HashMap` key?]{level=senior}
The structure has no idea the field changed. In a `HashMap`/`HashSet` the element still sits in the bucket computed from the old hash, so `get`/`contains` compute the new bucket and miss it; in a `TreeSet`/`TreeMap` the element is now in the wrong place in the tree, searches go down the wrong branch, and `remove` fails too. No exception is thrown; the data just "disappears" and leaks. The fix is to use only immutable objects (records, `String`) as keys and set elements; if you really must change one, remove it, change it, and add it back.
:::

## Useful phrases for interviews

- "A TreeSet **decides uniqueness with compareTo**, so my comparator needs a final tie-breaker."
- "I'd use a TreeMap here because I need **range queries**, like the largest key below a threshold."
- "ConcurrentHashMap iterators are **weakly consistent**: they never throw, but they may not see the latest writes."
- "I'd use `computeIfPresent` here, because it **only touches the entry if it's already there**."
- "Two different members compared as equal, so the TreeSet **silently dropped one of them**."
- "The natural order is **one per class**; anything screen-specific goes into a separate comparator."
- "Fail-fast is **best effort**, so not seeing an exception doesn't prove the loop is correct."
- "A `NavigableMap` lets me ask for **the largest key at or below** a value, which a HashMap simply can't do."

Notes based on the Fundamentals of Backend course (Ronin Engineer) and the Hỏi Dân IT Java Core material, plus my own research, rewritten in my own words.
