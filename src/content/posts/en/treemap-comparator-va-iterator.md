---
title: "Java Collections: TreeSet, TreeMap, Comparator and iterators"
description: "Why a leaderboard built on a TreeSet loses players and a remove-while-iterating loop throws ConcurrentModificationException; how to think about ordered data, comparators consistent with equals, NavigableMap for nearest and range queries; how to review collection code an AI wrote."
date: 2026-11-17
area: dsa
level: mid
kind: concept
series: backend-fundamentals
tags: [treemap, navigablemap, comparator, comparable, fail-fast-iterator, listiterator]
---

> **Data structures** series: [1. Arrays, linked lists, stacks, queues](/en/posts/cau-truc-du-lieu) · [2. List, Set, Map](/en/posts/java-collections-list-set-map) · **3. TreeMap, Comparator, iterators** · [4. Inside ArrayList and HashMap](/en/posts/java-collections-ben-trong-jdk)

:::summary
```mermaid
flowchart LR
  C["compare(a, b) == 0"] --> D["the tree sees one element"]
  D --> L["data lost, no error"]
  T["add a tie-breaker: id"] --> OK["every element kept"]
```

- Ordered structures (`TreeSet`, `TreeMap`) treat two elements as duplicates when `compare` returns 0; they never ask `equals`.
- A comparator without a final tie-breaker (id) loses elements silently: 1,000 players in, 880 on the board.
- Pick `TreeMap` when you need "nearest" or "range" queries (`floorEntry`, `subMap`); otherwise use `HashMap`.
- Modify a collection while iterating only through the iterator or `removeIf`; otherwise fail-fast throws CME, but only as best effort.
- Many threads iterating and writing: choose weakly consistent (`ConcurrentHashMap`) or snapshot (`CopyOnWriteArrayList`) by read/write ratio.

**Read on if:** your code has a `TreeSet`, a `TreeMap`, a `Comparator` or a loop that removes while iterating, or you're about to review collection code an AI wrote.
:::

::::sheet
### TreeMap is a red-black tree
`TreeMap` keeps keys sorted with a **red-black tree** (a self-balancing search tree): every operation is O(log n). `TreeSet` is a `TreeMap` that uses only keys.

```java
var slots = new TreeMap<Integer, String>();
slots.put(9, "A"); slots.put(14, "B");
slots.floorEntry(12);   // 9=A, closest <= 12
slots.ceilingKey(12);   // 14
slots.subMap(8, 15);    // {9=A, 14=B}
```

### HashMap, LinkedHashMap or TreeMap
Default to `HashMap`. Pick `TreeMap` when you need key order or **nearest and range** queries.

| Type | Iteration order | `get`/`put` |
| --- | --- | --- |
| `HashMap` | Not guaranteed | O(1) average |
| `LinkedHashMap` | Insertion order | O(1) average |
| `TreeMap` | Ascending keys | O(log n) |

### Duplicates by compareTo
`TreeSet`/`TreeMap` never call `equals`. Two elements with **`compare == 0`** count as one: `add` returns `false`, silently.

```java
// compareTo by age, then name; id forgotten
ranking.add(new Member(1, "An", 20));
ranking.add(new Member(2, "An", 20));
ranking.size();   // 1: a member is lost
```

### Comparable or Comparator
**`Comparable`** is the natural order inside the class, one per class. **`Comparator`** is an external order, as many as you like.

- Numbers, dates, versions: `Comparable`
- Price, name, score per screen: `Comparator`
- Add a final tie-breaker: `.thenComparingInt(Member::id)`
- Nulls: `Comparator.nullsLast(...)`

### Modifying while iterating
A **fail-fast** iterator checks `modCount` on each `next()` and throws `ConcurrentModificationException` on mismatch. To modify, go through the iterator or `removeIf`.

```mermaid
flowchart TD
  A{"Modify while iterating"} -->|"One thread"| B["iterator.remove, removeIf"]
  A -->|"Many threads"| C["ConcurrentHashMap: weakly consistent"]
  A -->|"Read-heavy, rare writes"| D["CopyOnWriteArrayList: snapshot"]
  A -->|"Any other path"| E["CME, best effort"]
```

### Remember
- `TreeMap` answers "nearest" and "in range" questions.
- Natural ordering should be consistent with `equals`.
- `ListIterator` goes both ways and can `add`/`set` in place.
- "Fail-safe" doesn't appear in the Javadoc.
### Interview points
- Two objects in a `TreeSet`, `size()` is 1? → `compareTo` returned 0, so duplicates.
- Fail-fast vs fail-safe? → Throws CME vs weakly consistent or snapshot.
- Mutating a field of an element in a `TreeSet`? → Wrong tree position, lookups miss it.
### Common mistakes
- A comparator without a tie-breaker silently drops elements.
- Assuming CME always fires: removing the second-to-last in for-each doesn't.
- `CopyOnWriteArrayList` with frequent writes: every write copies, O(n).
::::

## 1. The real problem

A leaderboard of 1,000 players lives in a `TreeSet` sorted by score, descending. The top page shows only **880 players**: the 120 who tied with someone are gone. No exception, and the test with 5 players on different scores is green.

## 2. Why ordered structures swallow data

**Key idea:** an ordered structure uses the comparison as its definition of "duplicate"; if the comparison can't tell two elements apart, the structure keeps only one.

A search tree can only go left, go right or stop. `compare` returning 0 means "already here": `add` returns `false`, `put` overwrites the value.

```mermaid
flowchart TD
  N["Add Binh, 4,200 points"] --> Q{"Compare with An, 4,200 points"}
  Q -->|"< 0"| L["go left"]
  Q -->|"> 0"| R["go right"]
  Q -->|"= 0"| X["treated as present, Binh dropped"]
```

This isn't a Java quirk: C# `SortedSet<T>` defines duplicates by its comparer; SQL `ORDER BY score LIMIT 10` without a unique column may return a different set each time. A Redis sorted set keeps members unique and orders equal scores by member string. Three common shapes:

| Bug | Symptom | Root cause |
| --- | --- | --- |
| Comparator without a tie-breaker | missing elements, `size()` below the number added | `compare == 0` for two different elements |
| Mutating a field used as the key | `contains` returns `false` for an element you just added | the element sits in the wrong place in the tree |
| Modifying a collection while iterating | `ConcurrentModificationException`, or sometimes no exception and a skipped element | a structural change outside the iterator |

## 3. Mental model

**Key idea:** before choosing a structure, ask "do I need order or nearest-key queries"; if so, the comparator must tell every pair of different elements apart.

Picture it: a `HashMap` is a wall of numbered lockers, instant if you know the number. A `TreeMap` is a shelf sorted alphabetically: a bit slower to search, but you can ask for "the closest book before M".

| Structure | Use when | Don't use when |
| --- | --- | --- |
| `HashMap`, `HashSet` | lookup by key, no order needed (the default) | you need ordered iteration or range queries |
| `LinkedHashMap` | insertion order (JSON, reports), an LRU cache | you need the keys sorted by value |
| `TreeMap`, `TreeSet` | nearest, range, always-ascending iteration | you sort once at output time: `HashMap` plus a sort is cheaper |
| `ConcurrentSkipListMap` | many threads and ordering | a single thread |
| `CopyOnWriteArrayList` | reads vastly outnumber writes (listeners) | frequent writes: each write copies, O(n) |

Three rules that keep you safe:

- A comparator always ends with a unique key (id), so `compare == 0` only when `equals`.
- Don't change fields used in comparison while the element is in a tree or used as a key; use immutable records.
- To remove while iterating: `removeIf` or `iterator.remove()`, never `list.remove` inside a for-each.

## 4. In Java

**Key idea:** three habits fix all three bugs; most are one line.

```java
// Final tie-breaker: nobody with an equal score is swallowed
Comparator<Player> ranking = Comparator.comparingInt(Player::score).reversed()
        .thenComparingLong(Player::id);
NavigableSet<Player> board = new TreeSet<>(ranking);   // 1,000 in, 1,000 out

// Nearest-key query: tier by total spend
NavigableMap<Integer, String> tiers = new TreeMap<>(
        Map.of(0, "STANDARD", 5_000_000, "SILVER", 20_000_000, "GOLD"));
tiers.floorEntry(7_500_000).getValue();                // "SILVER"

// Remove while iterating: no list.remove inside a for-each
emails.removeIf(e -> e.endsWith("@test.local"));
```

Other languages: C# has `SortedSet<T>` and `SortedDictionary` with an `IComparer`; Go and Node.js have no sorted tree in the standard library (Go code often uses `slices.SortFunc` or a B-tree library). Read [part 2](/en/posts/java-collections-list-set-map) first (`equals`/`hashCode`). The demos ran on JDK 21.

::::deep[Decision diagram for structures and operations]
```mermaid
flowchart TD
  A{"What do you need?"} -->|"Fast key lookup"| B["HashMap O(1)"]
  A -->|"Order, nearest, range"| C["TreeMap O(log n)"]
  C --> D["floorEntry, ceilingKey, subMap"]
  C --> E["Duplicates by compareTo"]
  E --> F{"Which order?"}
  F -->|"Natural"| G["Comparable"]
  F -->|"Business"| H["Comparator"]
  I["Modify while iterating"] -->|"Via iterator"| J["iterator.remove, removeIf"]
  I -->|"Other path"| K["ConcurrentModificationException"]
```
::::

::::deep[TreeSet, TreeMap and NavigableMap]
Keys stay sorted at all times, at the cost of O(log n) per operation instead of O(1).

`TreeMap` is a **red-black tree** (a self-balancing BST that never degrades into a straight line); the Javadoc guarantees log(n) time for `containsKey`, `get`, `put` and `remove`. `TreeSet` is a `TreeMap` that only uses the keys. The order comes from the elements' `compareTo` (*natural ordering*, implement `Comparable`) or a `Comparator` passed to the constructor.


The BST underneath (inorder gives sorted order, validating a BST with a min–max range) and a booking-calendar problem using `floorEntry`/`ceilingKey`: see the [trees and heaps interview post](/en/posts/cay-va-heap-cho-phong-van).

:::pitfall[TreeSet/TreeMap decide duplicates with `compareTo`, not `equals`]{level=mid}
They never call `equals`/`hashCode`: `compare(a, b) == 0` means **one** element; `add` returns `false`, `put` overwrites the value, no warning.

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

A `HashSet` keeps both (a record's `equals` compares every component). Fix: add a final tie-breaker, e.g. `.thenComparingInt(Member::id)`. Similar cases: `String.CASE_INSENSITIVE_ORDER` merges `"Java"` and `"JAVA"`, and `BigDecimal` treats `1.0` and `1.00` as one.
:::

The real reason to choose `TreeMap` is `NavigableMap`: queries a `HashMap` can't answer.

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
::::

::::deep[Java 21: SequencedMap and SequencedCollection]
Since Java 21 (JEP 431), `NavigableMap` and `SortedMap` are subinterfaces of `SequencedMap`, and `TreeMap`, `LinkedHashMap` and `ConcurrentSkipListMap` all implement it. So `firstEntry()`, `lastEntry()`, `pollFirstEntry()` and `reversed()` have one name for insertion-ordered and sorted maps alike.

```java
tiers.reversed().firstEntry();   // 20000000=GOLD: a reversed view, no copy
```

`TreeMap.putFirst`/`putLast` always throw `UnsupportedOperationException`: the comparator decides the order, so you can't place an entry by hand. `LinkedHashMap.putFirst` works.
::::

::::deep[`null` keys in HashMap, TreeMap and ConcurrentHashMap]
- `HashMap` allows one `null` key, and `HashSet` one `null` element.
- `TreeMap`/`TreeSet` with natural ordering throw `NullPointerException` on a `null` key, because they have to call `compareTo`. They accept `null` only if the Comparator handles it, e.g. `Comparator.nullsFirst(...)`.
- `ConcurrentHashMap` forbids `null` for both keys and values.
::::

::::deep[HashMap, LinkedHashMap and TreeMap compared]
:::tradeoff[HashMap, LinkedHashMap or TreeMap]{level=mid}
| | `HashMap` | `LinkedHashMap` | `TreeMap` |
| --- | --- | --- | --- |
| Iteration order | Not guaranteed | Insertion order (or access order) | Ascending by key |
| `get`/`put` | O(1) average | O(1) average | O(log n) |
| `null` key | One | One | No (natural ordering) |
| Range / nearest queries | No | No | Yes (`floor`, `subMap`...) |
| Memory per entry | Least | Two extra pointers | Tree node: 3 pointers + a color |

- Default `HashMap`; insertion order (JSON, reports) or an LRU cache: `LinkedHashMap`.
- Key order, range/nearest queries: `TreeMap`. Sorting once at output time? A `HashMap` plus sorting its entries is usually cheaper.
- Multiple threads: `ConcurrentHashMap`, or `ConcurrentSkipListMap` when you also need ordering.
:::
::::

::::deep[Comparable and Comparator]
`Comparable` is the natural ordering inside the class (one); `Comparator` is an external ordering, for business rules or classes you can't modify.


| | Method | Examples |
| --- | --- | --- |
| **`Comparable<T>`** | `compareTo` | `String` alphabetically, `Integer` by value, `LocalDate` chronologically |
| **`Comparator<T>`** | `compare` | As many as you like, including for library classes |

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

An "obvious" order (numbers, dates, versions): `Comparable`. An order set by the business rule or screen (price, name, score): a `Comparator`; keep it out of `compareTo`.

The Javadoc recommends the natural ordering be **consistent with `equals`** (`a.compareTo(b) == 0` exactly when `a.equals(b)`); break it and `TreeSet` and `HashSet` disagree (like `Member` above). The `TreeMap` Javadoc spells it out: with an ordering inconsistent with `equals` the map is still well-defined, it just fails to obey the general contract of `Map`. Comparator traps (subtraction overflow, contract violations, `null`): [Merge sort, quicksort and how Java sorts](/en/posts/thuat-toan-co-ban-phan-2).
::::

::::deep[Iterator, ListIterator and fail-fast]
Change a collection while iterating only through the iterator (`iterator.remove()`, `ListIterator.add/set`) or `removeIf`; any other way and fail-fast throws `ConcurrentModificationException` (CME), though not every time.

`Iterator` works on every `Collection` (`hasNext`, `next`, `remove`). `ListIterator` exists only for `List`: it moves both ways, knows its position, and adds or replaces right where it stands.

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

**Fail-fast:** the collection counts structural changes in `modCount`; the iterator remembers it at creation, compares on every `next()`, and throws CME on a mismatch. It is a **best-effort** bug detector, not synchronization: like a door chime, a ring means someone came in, silence proves nothing. The Javadoc is blunt: a program that depends on this exception for its correctness is wrong; use it only to detect bugs.

:::tradeoff[Fail-fast, weakly consistent or snapshot iterators]{level=mid}
| Kind | Examples | Modified during iteration | Cost |
| --- | --- | --- | --- |
| Fail-fast | `ArrayList`, `HashMap`, `HashSet` | Throws CME (best effort) | Nothing extra |
| Weakly consistent | `ConcurrentHashMap`, `ConcurrentLinkedQueue`, `ConcurrentSkipListMap` | Never throws; may or may not reflect changes made after the iterator was created; never returns an element twice | More complex concurrent structures |
| Snapshot (copy-on-write) | `CopyOnWriteArrayList`, `CopyOnWriteArraySet` | Never throws; iterates over a snapshot taken at creation; `iterator.remove()` throws `UnsupportedOperationException` | Every write copies the whole array: O(n) |

- Single thread, removing while iterating: `iterator.remove()` or `removeIf` is enough.
- Many threads, mixed reads and writes: `ConcurrentHashMap`; iteration isn't a snapshot, so a `size()` or sum taken during writes is only an estimate.
- Reads vastly outnumber writes (listeners, configuration): `CopyOnWriteArrayList`; frequent writes burn CPU and make garbage.
- "Fail-safe" is the popular name for the last two; the Javadoc says "weakly consistent" and "snapshot".
:::
::::

::::deep[Why fail-fast is only best effort: removing the second-to-last element]
:::til[Removing the second-to-last element in a for-each doesn't throw `ConcurrentModificationException`]{level=senior}
```java
List<String> l = new ArrayList<>(List.of("a", "b", "c"));
for (String s : l) if (s.equals("b")) l.remove(s);   // no exception, l = [a, c]
```

A for-each calls `hasNext()` before `next()`, and `ArrayList`'s iterator implements `hasNext()` as `cursor != size`. After removing `"b"`, `cursor = 2` and `size = 2`, so the loop ends before `next()` can check `modCount`. The element `"c"` is **never visited**; remove `"a"` instead and you do get a CME. The absence of an exception doesn't prove the code is correct.
:::
::::

## 5. Working with AI

**Key idea:** an AI writes comparators and collection loops fast, and often tests only with distinct data; what you check yourself is ties and modify-while-iterating.

**Delegate to the AI:** writing a `Comparator` chain from a spec, generating test data with equal scores, equal names and `null`s, turning a for-each with `remove` into `removeIf`.

**Check yourself in AI-written code:**

- [ ] Every comparator used for a `TreeSet`/`TreeMap` ends with a unique key (id).
- [ ] No comparator uses subtraction (`a.score - b.score`); use `Integer.compare` or `Comparator.comparingInt`.
- [ ] Tests have at least two elements tied on every key except id, and assert `size()` equals the number added.
- [ ] No `list.remove`/`map.remove` inside a for-each; remove with `removeIf` or `iterator.remove()`.
- [ ] Elements in a tree or used as keys are immutable records, with no setters for compared fields.
- [ ] A collection shared across requests (a singleton bean) is a concurrent structure, not a bare `ArrayList`/`TreeMap`.

**Sample prompt:**

```text
Here is the comparator and TreeSet behind our leaderboard (code below).
1. List the pairs of different elements for which the comparator returns 0.
2. Write a JUnit test adding 1,000 players with random scores in [0, 5000),
   asserting size() == 1000; it must fail if the comparator lacks a tie-breaker.
3. Point out every place that modifies a collection while iterating it.
Don't change the code until I agree with the list above.
```

## 6. Exercises for the AI era

**Key idea:** train judgment: find the tie bug in an AI comparator, choose a structure by read/write ratio, read a CME from a log.

### Exercise 1: Review the leaderboard an AI wrote

An AI produced the code below, saying "tested, sorts correctly by score descending". Its test has 5 players scoring 100, 90, 80, 70, 60. Find the bug, name a test that proves it, then fix it.

```java
record Player(long id, String name, int score) {}

NavigableSet<Player> board =
        new TreeSet<>(Comparator.comparingInt(Player::score).reversed());

void submit(Player p) { board.add(p); }
List<Player> top(int k) { return board.stream().limit(k).toList(); }
```

::::deep[Solution to Exercise 1]
The bug: the comparator compares scores only. Two players with equal scores give `compare == 0`, and the `TreeSet` keeps the first and drops the second; `add` returns `false` but `submit` ignores it.

The proving test: 1,000 players, scores from `new Random(42).nextInt(5000)`, assert `board.size() == 1000`. On JDK 21:

```text
bad=880 good=1000
```

Fix: `.thenComparingLong(Player::id)`. One more bug lives outside the snippet: when a player's score changes you must `remove` the old one and `add` the new one; mutating the field in place leaves the tree inconsistent. Senior note: with several instances or threads a `TreeSet` isn't enough; a Redis sorted set (`ZADD`, `ZREVRANGE`) keeps members unique and orders equal scores by member string.
::::

### Exercise 2: Choose between two designs for tier lookup

4 tiers by total spend, 2,000 reads per second, thresholds change once a quarter. The AI offers two designs: an **`if/else` chain**, and **`TreeMap.floorEntry`** with thresholds loaded from configuration. Pick one, explain why and say what would change your choice.

::::deep[Solution to Exercise 2]
Pick `TreeMap.floorEntry`: thresholds are data, not code, so changing a tier needs no deploy; O(log n) over 4 keys is negligible. An `if/else` chain is acceptable when tiers almost never change and there are only 2–3 thresholds.

What changes the choice: thresholds reloaded at runtime while many threads read. Then build a new `TreeMap` and assign it to a `volatile` field (or an `AtomicReference`) instead of mutating the map being read; or use `ConcurrentSkipListMap`. If the thresholds live in the database, `SELECT ... WHERE min_spend <= ? ORDER BY min_spend DESC LIMIT 1` does the same job.
::::

### Exercise 3: Read an incident

A cleanup job at 2 a.m. fails now and then; the log shows `java.util.ConcurrentModificationException at java.util.ArrayList$Itr.checkForComodification`. Rerunning it by hand works. The job iterates `activeSessions`, an `ArrayList` in a singleton bean, while login requests keep calling `add`. What is the bug, what do you do in the next 15 minutes, and what is the root fix?

::::deep[Solution to Exercise 3]
- The bug: one thread iterates while another changes the structure; fail-fast catches **some** of those runs (best effort), hence the intermittent failures. The runs that don't throw are worse: `ArrayList` isn't thread-safe, so elements can be lost or skipped.
- Next 15 minutes: rerun the job by hand to clear expired sessions, and log the element count before and after.
- Root fix: don't keep shared state in an `ArrayList`. Sessions by id go into a `ConcurrentHashMap`, cleaned with `removeIf` on `values()` (a weakly consistent iterator, no CME); read-mostly, rarely written data can use `CopyOnWriteArrayList`. With several instances the sessions belong in Redis or the database, with a TTL.
::::

::::deep[Lab 09: managing club members, solution and notes]
Task: a `Member` class with `id`, `name`, `age`, whose natural order is **age ascending, then name** for equal ages. Then:

1. `ArrayList<Member>`: add 5 members and print them.
2. `HashSet<Integer>`: add the members' IDs, try adding a duplicate ID, print the IDs.
3. `TreeSet<Member>`: add the members to get a ranking by age and print it.
4. `HashMap<Integer, Integer>`: bonus points by ID for 3 members, add 10 points to member 1 **if present**, print.
5. `TreeMap<Integer, String>`: ID → name for every member, print it and look at the key order.

Hint: the task hides a trap in step 3. Try two members with the same name and age.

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

- **`HashSet<Integer>` needs no custom `equals`/`hashCode`.** The task hints that you have to write them, but `Integer` already has both. You only care when you put `Member` itself into a `HashSet`, and the record generates them.
- **"Age, then name" as stated loses data.** IDs 1 and 4 are both "An", aged 25, so `compareTo == 0` and the `TreeSet` silently keeps only one (last output line: size 4). The task never mentions this. The solution adds `id` as a final tie-breaker, which also makes the ordering consistent with the record's `equals`.
- **"Add 10 points if present"** is exactly what `computeIfPresent` does: one lookup, no `containsKey` + `get` + `put`. For "create with 10 points if absent", use `merge(1, 10, Integer::sum)`.
- The `TreeMap` always prints in ascending ID order even though IDs were added as 3, 1, 5, 2, 4. A `HashMap` with small `Integer` keys may *look* ordered too, but that's a coincidence (an `Integer`'s hash is its own value); don't rely on it.
- Declare `NavigableSet`/`NavigableMap` rather than `Set`/`Map` when you need `ceilingEntry`, `headSet` and friends.

What a senior would improve:

- Keep `Member` **immutable** (a record, no setters). The task asks for setters, but changing the `age` of an element inside a `TreeSet` corrupts the tree (the element sits in the wrong place and `contains` returns `false`), exactly like mutating a `HashMap` key.
- Don't bake "by age" into `compareTo` if it's just one screen's ordering. A more sensible natural order is by `id`; the ranking uses its own `Comparator`.
- If several threads add points concurrently, `HashMap` isn't safe: use `ConcurrentHashMap.merge`, or better, let the database do it (`UPDATE ... SET points = points + 10`).
::::

## Remember

- [ ] Explain why a `TreeSet` "swallows" an element that isn't `equals`, and fix it with a tie-breaker.
- [ ] Know when to pick `TreeMap` over `HashMap`.
- [ ] Write `floorEntry`/`subMap` for a tier table or a time window.
- [ ] Know when to use `Comparable` and when to use `Comparator`.
- [ ] Explain `modCount` and why fail-fast is only best effort.
- [ ] Tell fail-fast, weakly consistent and snapshot iterators apart, and choose by read/write ratio.
- [ ] Review AI-written comparators with the checklist in section 5 and demand a test with ties.

References (checked November 2026): [`TreeMap` Javadoc (Java 25)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/TreeMap.html), [`SequencedMap` Javadoc](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/SequencedMap.html) and [JEP 431](https://openjdk.org/jeps/431), [`CopyOnWriteArrayList` Javadoc](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/CopyOnWriteArrayList.html), [Redis sorted sets](https://redis.io/docs/latest/develop/data-types/sorted-sets/), [PostgreSQL: LIMIT and OFFSET](https://www.postgresql.org/docs/current/queries-limit.html).

## Useful phrases for interviews

- "A TreeSet **decides uniqueness with compareTo**, so my comparator needs a final tie-breaker."
- "I'd use a TreeMap here because I need **range queries**, like the largest key below a threshold."
- "ConcurrentHashMap iterators are **weakly consistent**: they never throw, but they may not see the latest writes."
- "I'd use `computeIfPresent` here, because it **only touches the entry if it's already there**."
- "Two different members compared as equal, so the TreeSet **silently dropped one of them**."
- "The natural order is **one per class**; anything screen-specific goes into a separate comparator."
- "Fail-fast is **best effort**, so not seeing an exception doesn't prove the loop is correct."
- "A `NavigableMap` lets me ask for **the largest key at or below** a value, which a HashMap simply can't do."
