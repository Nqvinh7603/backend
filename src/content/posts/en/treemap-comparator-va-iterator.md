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

A game keeps its leaderboard in a `TreeSet` sorted by descending score. Tested with 5 players on different scores, it is right. In real use 1,000 players have submitted a score and the page shows 880. The log is clean, and the other 120 are writing in to ask where their scores went.

You can reproduce that exact number: take 1,000 players with scores from `new Random(42).nextInt(5000)`, put them in the `TreeSet`, and `size()` is 880.

## The tree only asks the comparator

A `TreeSet` is a search tree. To add an element it walks down from the root and asks the comparator one thing at each node: left, right, or stop? A comparator that returns 0 means stop, "I already have this". On the leaderboard, two players with 3,200 points compare as 0. The later one isn't added, `add` returns `false`, and nobody looks at that return value.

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

## Which tier is a customer who spent 7.5 million in

`HashMap` is faster and is the default choice. What it can't do is find the nearest threshold. Membership tiers are a familiar example: STANDARD from 0, SILVER from 5 million, GOLD from 20 million. A customer has spent 7.5 million, and no key equals 7.5 million.

```java
// Membership tiers: each key is the tier's starting threshold
NavigableMap<BigDecimal, String> tiers = new TreeMap<>(Map.of(
        BigDecimal.ZERO, "STANDARD",
        new BigDecimal("5000000"), "SILVER",
        new BigDecimal("20000000"), "GOLD"));
tiers.floorEntry(new BigDecimal("7500000")).getValue();   // "SILVER"
```

`floorEntry` finds the largest threshold that doesn't exceed the value you pass. Its relatives are `ceilingEntry` for the other direction and `subMap` for a range, such as every appointment from 8:00 to 15:00. Adding a tier means adding one row of data, with no chain of `if`s to edit.

If you only need to print in order once, keep the `HashMap` and sort when you print. Keeping things in order for the whole life of the program has a price, O(log n) for every operation.

## Removing while you iterate

The remaining bug shows up with every kind of collection. You walk a list of sessions with a `for` loop, call `list.remove(s)` on an expired one, and get a `ConcurrentModificationException`. The name says "concurrent", but one thread is enough. The iterator remembers how many times the list has been modified, compares on each `next()`, and throws when the numbers differ.

The more worrying case is when it doesn't throw. Take a list with a, b, c, d and remove c inside the `for` loop: the loop ends right after c, d is never looked at, and there is no error. So don't take the absence of an exception as proof that the code is right. Hand the removal to the collection:

```java
// Removing while iterating
sessions.removeIf(s -> s.expiresAt().isBefore(now));
```

If one thread iterates while another adds, `removeIf` won't save you, and you need a type made for several threads. That is usually `ConcurrentHashMap`. `CopyOnWriteArrayList` only suits lists that are hardly ever written, because each write copies the whole thing.

## Exercises

### Exercise 1: One player, three rows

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

### Exercise 2: The error at 2 a.m.

A cleanup job sometimes fails with `ConcurrentModificationException at ArrayList$Itr.checkForComodification`, and passes when you rerun it by hand. It iterates over `activeSessions`, an `ArrayList` in a singleton bean, while login requests keep calling `add` on it. What is going on, and how do you fix it?

::::deep[Solution to Exercise 2]
Another thread adds an element while the job is iterating. The iterator only notices some of the time, and the rest slips through. Those runs are the bigger worry, because an `ArrayList` can't handle several threads modifying it and may already have lost sessions.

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
