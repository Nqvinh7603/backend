---
title: "Java Collections: TreeSet, TreeMap, Comparator and iterators"
description: "A leaderboard takes in 1,000 players and shows 880, with nothing in the log. We trace how a TreeSet swallowed 120 people, see when TreeMap is worth choosing over HashMap, and how to remove elements while iterating."
date: 2026-11-17
area: dsa
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [treemap, navigablemap, comparator, comparable, fail-fast-iterator, listiterator]
---

> **Data structures** series: [1. Arrays, linked lists, stacks, queues](/en/posts/cau-truc-du-lieu) · [2. List, Set, Map](/en/posts/java-collections-list-set-map) · **3. TreeMap, Comparator, iterators** · [4. Inside ArrayList and HashMap](/en/posts/java-collections-ben-trong-jdk)

:::summary
`TreeSet` and `TreeMap` treat two elements as the same one when the comparator returns 0; they never ask `equals`. So a comparator used in a tree must always end with a key that can't repeat, usually the id. Choose `TreeMap` when you need the nearest threshold or a range, and `HashMap` for exact lookups.
:::

::::sheet
### TreeMap keeps keys sorted in a red-black tree
`TreeMap` stores keys in a self-balancing **red-black tree**, so lookups, inserts and removals are O(log n). `TreeSet` is a `TreeMap` with only keys.

```java
var slots = new TreeMap<Integer, String>();
slots.put(9, "A"); slots.put(14, "B");
slots.floorEntry(12);   // 9=A, closest <= 12
slots.ceilingKey(12);   // 14
slots.subMap(8, 15);    // {9=A, 14=B}
```

### Choosing HashMap, LinkedHashMap or TreeMap
Use `HashMap` by default. Pick `TreeMap` for key order, the nearest key or a key range.

| Type | Iteration order | `get`/`put` |
| --- | --- | --- |
| `HashMap` | Not guaranteed | O(1) average |
| `LinkedHashMap` | Insertion order | O(1) average |
| `TreeMap` | Ascending keys | O(log n) |

### TreeSet detects duplicates with compareTo
`TreeSet` doesn't call `equals` on add. If the comparison returns 0, the element is a duplicate and `add` returns `false`.

```java
// compareTo by age, then name; id forgotten
ranking.add(new Member(1, "An", 20));
ranking.add(new Member(2, "An", 20));
ranking.size();   // 1: a member is lost
```

### Comparable vs Comparator
**`Comparable`** is the natural order inside the class, one per class. A **`Comparator`** is written outside it, and you can have many.

- `Comparable` suits numbers, dates and versions
- `Comparator` suits price, name or score per screen
- `.thenComparingInt(Member::id)` adds a final tie-breaker
- `Comparator.nullsLast(...)` puts nulls last

### Removing elements while iterating a collection
A **fail-fast** iterator throws `ConcurrentModificationException` when `next()` sees a changed `modCount`. Remove elements with `iterator.remove()` or `removeIf`.

```mermaid
flowchart TD
  A{"Modify while iterating"} -->|"One thread"| B["iterator.remove, removeIf"]
  A -->|"Many threads"| C["ConcurrentHashMap: weakly consistent"]
  A -->|"Read-heavy, rare writes"| D["CopyOnWriteArrayList: snapshot"]
  A -->|"Any other path"| E["CME, best effort"]
```

### Remember
- `TreeMap` finds the nearest key or a key range.
- Natural ordering should be consistent with `equals`.
- `ListIterator` moves both ways and supports `add` and `set`.
- The Javadoc doesn't use the term "fail-safe".
### Interview points
- Why is `size()` 1 after adding two objects to a `TreeSet`? → `compareTo` returned 0.
- How do fail-fast and fail-safe differ? → Fail-fast throws CME; the other is weakly consistent or uses a snapshot.
- What if you change an element's field in a `TreeSet`? → It is misplaced and lookups may miss it.
### Common mistakes
- A comparator without a tie-breaker makes a `TreeSet` drop elements.
- Assuming CME is always thrown; removing the second-to-last element doesn't throw.
- Using `CopyOnWriteArrayList` with frequent writes; each write copies the array.
::::

A game keeps its leaderboard in a `TreeSet` sorted by descending score. Tested with 5 players on different scores, it is right. In real use 1,000 players have submitted a score and the page shows 880. The log is clean, and the other 120 are writing in to ask where their scores went.

You can reproduce that exact number: take 1,000 players with scores from `new Random(42).nextInt(5000)`, put them in the `TreeSet`, and `size()` is 880.

## TreeSet treats elements as equal when the comparator returns 0

A `TreeSet` is a search tree. To add an element it walks down from the root and calls the comparator at each node to decide whether to go left, go right or stop. When the comparator returns 0, the tree stops and treats the element as already present. On the leaderboard, two players with 3,200 points compare as 0. The later one isn't added, `add` returns `false`, and nobody looks at that return value.

`equals` is never called. However carefully you wrote it to compare ids, the tree doesn't know.

The fix is to end the comparator with a key that never repeats, called a tie-breaker:

```java
// A final tie-breaker: nobody with a tied score gets swallowed
Comparator<Player> ranking = Comparator.comparingInt(Player::score).reversed()
        .thenComparingLong(Player::id);
NavigableSet<Player> board = new TreeSet<>(ranking);   // 1,000 in, 1,000 out
```

`TreeMap` behaves the same way, except that on a repeated key it overwrites the old value. A test for this kind of code needs two elements that tie on everything except the id, and then checks that `size()` equals the number added.

There is one more weak spot. If you change the score of an element that is already in the tree, the tree doesn't rearrange itself, and the next search goes the wrong way. Putting only immutable records into it is the safest habit.

## Finding the nearest key with TreeMap and floorEntry

`HashMap` is faster and is the default choice. What it can't do is find the nearest threshold. Membership tiers are a familiar example: STANDARD from 0, SILVER from 5 million, GOLD from 20 million. A customer has spent 7.5 million, and no key equals 7.5 million.

```java
// Membership tiers: each key is the tier's starting threshold
NavigableMap<BigDecimal, String> tiers = new TreeMap<>(Map.of(
        BigDecimal.ZERO, "STANDARD",
        new BigDecimal("5000000"), "SILVER",
        new BigDecimal("20000000"), "GOLD"));
tiers.floorEntry(new BigDecimal("7500000")).getValue();   // "SILVER"
```

`floorEntry` finds the largest threshold that doesn't exceed the value you pass. `TreeMap` also has `ceilingEntry` for the other direction and `subMap` for a range, such as every appointment from 8:00 to 15:00. Adding a tier means adding one row of data, with no chain of `if`s to edit.

If you only need to print in order once, keep the `HashMap` and sort when you print. A `TreeMap` has to keep its order after every insert and removal, so each operation costs O(log n).

## ConcurrentModificationException when removing while iterating

This bug shows up with most everyday collections, such as `ArrayList`, `HashMap` and `TreeMap`. You walk a list of sessions with a `for` loop, call `list.remove(s)` on an expired one, and get a `ConcurrentModificationException`. The name says "concurrent", but one thread is enough. The iterator remembers how many times the list has been modified, compares on each `next()`, and throws when the numbers differ.

The more worrying case is when it doesn't throw. Take a list with a, b, c, d and remove c inside the `for` loop: the loop ends right after c, d is never looked at, and there is no error. So don't take the absence of an exception as proof that the code is right. Hand the removal to the collection:

```java
// Removing while iterating
sessions.removeIf(s -> s.expiresAt().isBefore(now));
```

If one thread iterates while another adds, `removeIf` isn't enough, and you need a type made for several threads. That is usually `ConcurrentHashMap`. `CopyOnWriteArrayList` only suits lists that are hardly ever written, because each write copies the whole thing.

## Exercises

### Exercise 1: A TreeSet with three rows for one player

The comparator already ends with the id, as above. The AI adds a method for submitting scores:

```java
void submit(Player p) { board.add(p); }

submit(new Player(7, 100));
submit(new Player(7, 250));
submit(new Player(7, 180));
```

How many times does player 7 appear on the board? Fix it so that each player has a single row with their best score.

::::deep[Solution to Exercise 1]
Three times, with 250, 180 and 100 points. The comparator looks at the score first, so to the tree these are three different records.

The tree can't find a player by id, so you need a `Map<Long, Player> best` holding each player's best score. On submit, take the old entry from the map; if the new score isn't higher, stop there, otherwise call `board.remove(old)`, `board.add(p)` and `best.put(p.id(), p)`. You have to remove exactly the old entry, because the tree searches by score and id together.

If several requests submit at once, both structures have to be changed under the same lock. With several instances, move to a Redis sorted set, where `ZADD` with `GT` already keeps the highest score.
::::

### Exercise 2: ConcurrentModificationException in a session cleanup job

A cleanup job sometimes fails with `ConcurrentModificationException at ArrayList$Itr.checkForComodification`, and passes when you rerun it by hand. It iterates over `activeSessions`, an `ArrayList` in a singleton bean, while login requests keep calling `add` on it. What is going on, and how do you fix it?

::::deep[Solution to Exercise 2]
Another thread adds an element while the job is iterating. The iterator only notices some of the time; in other runs the job finishes without reporting anything. Those silent runs are the bigger worry, because an `ArrayList` can't handle several threads modifying it and may already have lost sessions.

Move to a `ConcurrentHashMap` keyed by session id and clean up with `sessions.values().removeIf(...)`. Iterating over this map doesn't throw. In exchange, a session added a moment ago may not be seen in this run, which doesn't matter for a cleanup.

When the app runs on several instances, each machine knows only its own sessions. At that point keep sessions in Redis with a TTL, and you don't need the job.
::::

## Useful phrases for interviews

- "A TreeSet **decides uniqueness with compareTo**, so my comparator needs a final tie-breaker."
- "I'd use a TreeMap here because I need **range queries**, like the largest key below a threshold."
- "ConcurrentHashMap iterators are **weakly consistent**: they never throw, but they may not see the latest writes."
- "I'd use `computeIfPresent` here, because it **only touches the entry if it's already there**."
- "Two different members compared as equal, so the TreeSet **silently dropped one of them**."
- "The natural order is **one per class**; anything screen-specific goes into a separate comparator."
- "Fail-fast is **best effort**, so not seeing an exception doesn't prove the loop is correct."
- "A `NavigableMap` lets me ask for **the largest key at or below** a value, which a HashMap simply can't do."
