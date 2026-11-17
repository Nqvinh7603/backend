---
title: "Data Structures: Arrays, Linked Lists, Stacks, Queues and Java Collections"
description: "From arrays, linked lists, stacks and queues to how ArrayList, LinkedList, ArrayDeque and HashMap really work inside the JDK."
date: 2026-11-17
area: dsa
level: junior
kind: concept
series: backend-fundamentals
tags: [arraylist, linked-list, hashmap, arraydeque, big-o, cache-locality]
---

Every program has to keep its data somewhere in memory, and the way you **lay that data out** decides which operations are cheap and which are expensive: reading the 1000th element, inserting at the front, looking something up by key, grabbing the newest item. A data structure is a way of organizing data **together with** the operations it supports (insert, update, delete, search). Pick the wrong one and your code is still correct, but it can be hundreds of times slower once the data grows.

This post covers the four basic linear structures (array, linked list, stack, queue), then the Java Collections Framework, and finally the "inside the JDK" details that senior interviews love to dig into.

## 1. Arrays

Say you need the sum of 10 numbers. Declaring ten variables `a0`, `a1`, ... doesn't scale. An array fixes that: a sequence of elements of the **same type**, **in order**, stored in **adjacent memory cells**.

Because the cells are adjacent, the address of element `i` is just `base + i * elementSize`. That's why index access is O(1).

```java
int[] scores = new int[10];          // 10 elements, all default to 0
for (int i = 0; i < scores.length; i++) {
    scores[i] = i * 10;
}
int sum = 0;
for (int s : scores) sum += s;
```

### 1.1. Static vs dynamic arrays

| | Static array | Dynamic array |
| --- | --- | --- |
| Size | Fixed once created | Grows automatically when full |
| Java example | `int[]`, `String[]` | `ArrayList<E>` |
| How it works | One contiguous block | Wraps a static array; when full, allocates a bigger one and copies over |

:::pitfall[Java arrays always live on the heap, not the stack]{level=junior}
The slides say a static array is "allocated at compile time" and "lives on the stack". That's true for local arrays in C/C++, but **not in Java**. In Java every array is an object, created at runtime with `new`, and it lives on the **heap**. Only the reference variable `scores` sits on the stack. The length can even be a variable (`new int[n]`); it just can't change after creation. (The JIT may optimize small arrays away through escape analysis, but that's a JVM detail, not language semantics.) Also, the correct syntax is `int[] nums = new int[10];`, not `int nums = new int[10]`.
:::

## 2. Linked lists

Arrays have two weak spots:

1. They need one **contiguous** block big enough for everything. For very large data that can be hard to get.
2. Inserting or deleting in the middle means **shifting** everything after that point.

A linked list solves this by making each element a separate **node** that can live anywhere in memory. A node has two parts: the value (`data`) and a reference (`next`) to the following node. The list keeps a `head`, usually a `tail`, and a `size`.

```mermaid
flowchart LR
  H([head]) --> A
  A["data: 10 | next"] --> B["data: 20 | next"]
  B --> C["data: 30 | next"]
  C --> N((null))
  T([tail]) --> C
```

### 2.1. Singly vs doubly linked lists

- **Singly linked list**: each node points only to the **next** one. You can only walk forward.
- **Doubly linked list**: each node points to both the **previous** (`prev`) and the **next** node. You can walk both ways and unlink a known node in O(1), at the cost of one extra reference per node.
- Another variant is the **circular linked list**, where the last node points back to the first. Handy for round-robin scheduling.

`java.util.LinkedList` is a **doubly linked list**.

### 2.2. Basic operations

- **get(index)**: walk from `head` one node at a time, so O(n).
- **insert(index, value)**: find the node before that position (O(n)), then rewire two references (O(1)). Inserting at the head is O(1); at the tail it's O(1) if you keep a `tail` pointer.
- **delete(index)**: find the node before it and make it "skip over" the removed node. Removing the head is O(1). Removing the tail of a *singly* linked list is still O(n), even with a `tail` pointer, because you need the second-to-last node.

```mermaid
flowchart LR
  subgraph "Insert X between A and B"
    A1[A] -. "old next" .-> B1[B]
    A1 -- "1. A.next = X" --> X1[X]
    X1 -- "2. X.next = B" --> B1
  end
```

The order of assignments matters: grab `A.next` (that is, B) **before** you overwrite it, or you lose the rest of the list.

### 2.3. Array vs linked list

:::tradeoff[Array/ArrayList vs linked list]{level=junior}
| Criterion | Array / ArrayList | Linked list |
| --- | --- | --- |
| Memory | Contiguous; a raw array has a fixed size | Scattered, grows one node at a time |
| Access by index | O(1), direct address math | O(n), must traverse |
| Insert/delete in the middle | O(n), elements shift | O(1) **once you have the node**, but finding it is O(n) |
| Insert/delete at the front | O(n) | O(1) |
| Append | O(1) amortized | O(1) with a `tail` |
| Cache behavior | Very CPU-cache friendly | Poor, nodes can be anywhere |
| Overhead per element | 1 reference (4 bytes with compressed oops) | 1 node object: header + 2–3 references (~24 bytes) |
| Good for | Read-heavy work, random access, known size | Lots of inserts/removals at the ends, unknown size |
:::

:::til[Cache locality makes ArrayList usually faster than LinkedList, even for middle inserts]{level=mid}
**Why does the cache matter so much?** The CPU doesn't read RAM byte by byte; it pulls in whole **cache lines** (usually 64 bytes). Scanning an `int[]` brings in 16 elements per fetch, and the hardware prefetcher can predict the next address. Walking a linked list means chasing a pointer to some other place at every step, which tends to miss the cache; one trip to main memory costs roughly 100 ns, hundreds of times more than an addition. So in practice `ArrayList` is often **still faster** than `LinkedList` even for inserts in the middle at moderate sizes: `System.arraycopy` shifts one contiguous block very quickly, while `LinkedList` spends most of its time just *getting to* the insertion point.

Rule of thumb: default to `ArrayList`. Need a stack or queue? Use `ArrayDeque`. `LinkedList` is rarely the best choice.
:::

## 3. Stacks

A stack is **LIFO** (Last In, First Out): the last element pushed is the first one out, like a pile of plates. You can only touch the **top**.

| Operation | Meaning | Complexity |
| --- | --- | --- |
| `push(x)` | Put x on top | O(1) |
| `pop()` | Remove and return the top | O(1) |
| `peek()` | Return the top without removing it | O(1) |
| `isEmpty()` | Is the stack empty? | O(1) |
| `isFull()` | Is it full? (only meaningful for a bounded stack) | O(1) |
| `size()` | Number of elements | O(1) |

Typical uses: the function call stack, undo/redo, bracket matching, infix-to-postfix conversion, DFS, the browser's Back button.

**Limitation:** a stack has no random access. Conceptually there is no "i-th element" to loop over with an index; to look at everything you pop until it's empty:

```java
Deque<String> stack = new ArrayDeque<>();
stack.push("a");
stack.push("b");
stack.push("c");
while (!stack.isEmpty()) {
    System.out.println(stack.pop());   // c, b, a
}
```

> Note: because `java.util.Stack` extends `Vector`, it actually *does* have `get(i)`. That's a design flaw, covered in section 6.3.

## 4. Queues

A queue is **FIFO** (First In, First Out): first come, first served, like a line at a ticket counter. You add at the **rear** and remove from the **front**.

| Operation | Meaning | Complexity |
| --- | --- | --- |
| `enqueue(x)` | Add x at the rear | O(1) |
| `dequeue()` | Remove and return the front | O(1) |
| `peek()` | Look at the front without removing it | O(1) |
| `size()` | Number of elements | O(1) |

Typical uses: BFS, job queues, buffers between producers and consumers, message brokers (Kafka and RabbitMQ are "queues" at the system level), thread pools (`ThreadPoolExecutor` is built around a `BlockingQueue`).

Like a stack, a queue doesn't support random access; you process it one element at a time.

:::tradeoff[`offer/poll/peek` vs `add/remove/element` on a Queue]{level=junior}
In Java, `Queue` is an **interface**, not a class. Each operation comes in two flavors:

| | Throws on failure | Returns a special value |
| --- | --- | --- |
| Insert | `add(e)` | `offer(e)` → `false` |
| Remove | `remove()` | `poll()` → `null` |
| Examine | `element()` | `peek()` → `null` |

For bounded queues (e.g. `ArrayBlockingQueue`), `offer` is the safer choice.
:::

## 5. The Java Collections Framework

Java has two families of containers:

- **Collection**: holds a group of elements (`List`, `Set`, `Queue`/`Deque`).
- **Map**: holds key/value pairs. `Map` does **not** extend `Collection`.

```mermaid
flowchart TB
  Iterable --> Collection
  Collection --> List
  Collection --> Set
  Collection --> Queue
  Queue --> Deque
  List --> ArrayList
  List --> LinkedList
  List --> Vector --> Stack
  Deque --> ArrayDeque
  Deque --> LinkedList
  Queue --> PriorityQueue
  Set --> HashSet --> LinkedHashSet
  Set --> SortedSet --> TreeSet
  Map --> HashMap --> LinkedHashMap
  Map --> SortedMap --> TreeMap
```

### 5.1. Collection and List

- `Collection` is the root interface: `add`, `remove`, `contains`, `size`, `isEmpty`, `iterator`, `stream`...
- `List` extends `Collection` with elements that are **ordered** and **may repeat**. It adds positional methods: `get(i)`, `set(i, e)`, `add(i, e)`, `remove(i)`, `indexOf`, `lastIndexOf`, `subList`.

### 5.2. ArrayList

`ArrayList` is the dynamic-array implementation of `List`. Three (really four) ways to iterate:

```java
List<String> names = new ArrayList<>(List.of("An", "Binh", "Chi"));

for (int i = 0; i < names.size(); i++) {        // 1. by index
    System.out.println(names.get(i));
}
for (String name : names) {                      // 2. enhanced for
    System.out.println(name);
}
Iterator<String> it = names.iterator();          // 3. Iterator
while (it.hasNext()) {
    String name = it.next();
    if (name.startsWith("B")) it.remove();       // the safe way to remove while iterating
}
names.forEach(System.out::println);              // 4. forEach + lambda (Java 8+)
```

:::pitfall[Removing inside an enhanced for loop throws `ConcurrentModificationException`]{level=junior}
A classic trap: calling `names.remove(...)` (e.g. on an `ArrayList`) **inside** an enhanced for loop throws `ConcurrentModificationException`. Use `iterator.remove()` or `names.removeIf(n -> n.startsWith("B"))`.
:::

:::pitfall[`list.remove(1)` on a `List<Integer>` removes by index, not by value]{level=junior}
On a `List<Integer>`, `list.remove(1)` removes the element at **index 1**; you need `list.remove(Integer.valueOf(1))` to remove the **value 1**.
:::

### 5.3. The Collections utility class

`java.util.Collections` (with an **s**) holds static helpers for collections:

```java
List<Integer> nums = new ArrayList<>(List.of(5, 3, 8, 1, 3));
Collections.sort(nums);                         // [1, 3, 3, 5, 8]
Collections.reverse(nums);                      // [8, 5, 3, 3, 1]
Collections.shuffle(nums);
int max = Collections.max(nums);                // 8
int freq = Collections.frequency(nums, 3);      // 2
Collections.swap(nums, 0, 1);
List<Integer> readOnly = Collections.unmodifiableList(nums);
List<Integer> syncList = Collections.synchronizedList(new ArrayList<>());
List<String> fives = Collections.nCopies(5, "x");
```

### 5.4. The Stack class and Queue

- `java.util.Stack`: `push`, `pop`, `peek`, `empty`, `search`.
- `Queue` is an interface; common implementations are `ArrayDeque`, `LinkedList`, `PriorityQueue` (removes by priority, not FIFO), and the `BlockingQueue` family for concurrency.

### 5.5. Set and HashSet

`Set` extends `Collection` but **forbids duplicates**: there are never two elements `e1`, `e2` with `e1.equals(e2)`.

:::pitfall[Overriding `equals` without `hashCode` lets a HashSet hold duplicates]{level=junior}
`HashSet` is the most common implementation. For it to treat two objects as "the same" the way you intend, the class must override **both** `equals()` **and** `hashCode()`. Override only `equals` and two equal objects can land in different buckets and both stay in the set.
:::

```java
// a record generates equals/hashCode from all its components
record Email(String value) {}

Set<Email> emails = new HashSet<>();
emails.add(new Email("a@x.com"));
emails.add(new Email("a@x.com"));
System.out.println(emails.size()); // 1
```

Alternatives: `LinkedHashSet` keeps insertion order, `TreeSet` keeps sorted order (O(log n)).

### 5.6. Map and HashMap

A `Map` stores key/value pairs with unique keys and lets you fetch a value by key very quickly. Key methods: `put`, `get`, `getOrDefault`, `containsKey`, `remove`, `keySet`, `values`, `entrySet`, `putIfAbsent`, `merge`, `computeIfAbsent`.

`HashMap` is by far the most used implementation. Section 6.4 explains how it works.

Since Java 8, `Map` has a group of methods that replace the "`get`, check for `null`, then `put`" dance:

```java
Map<String, Integer> stock = new HashMap<>();

stock.getOrDefault("apple", 0);              // 0; does NOT write anything into the map
stock.putIfAbsent("apple", 10);              // puts only if the key is absent (or mapped to null)
stock.merge("apple", 5, Integer::sum);       // present, so add: apple=15
stock.merge("pear", 3, Integer::sum);        // absent, so put 3
stock.compute("apple", (k, v) -> v == null ? 1 : v * 2);   // recompute from the old value

// Group by key (a multimap) without any if
Map<String, List<String>> byDept = new HashMap<>();
byDept.computeIfAbsent("dev", k -> new ArrayList<>()).add("An");
byDept.computeIfAbsent("dev", k -> new ArrayList<>()).add("Binh");   // {dev=[An, Binh]}

// Iterate: entrySet gives key and value together, with no extra get per element
for (Map.Entry<String, Integer> e : stock.entrySet()) {
    System.out.println(e.getKey() + " = " + e.getValue());
}
stock.entrySet().removeIf(e -> e.getValue() == 0);   // safe removal while iterating
```

A few details people miss:

- A `merge`/`compute`/`computeIfPresent` function that returns `null` **removes** the entry. `merge("pear", -3, (a, b) -> a + b == 0 ? null : a + b)` removes `pear` once it reaches 0.
- Iterating `keySet()` and calling `get(key)` inside the loop hashes every key twice; on a `TreeMap` it adds another O(log n) lookup. Use `entrySet()` or `forEach((k, v) -> ...)`.
- The mapping function passed to `computeIfAbsent` must not modify the same map. Memoizing a recursive Fibonacci with `memo.computeIfAbsent(n, k -> fib(k - 1) + fib(k - 2))` throws `ConcurrentModificationException` on a `HashMap` since Java 9 (on a `ConcurrentHashMap` it may hang or throw `IllegalStateException`). Compute the value first, then `put` it.

### 5.7. TreeSet, TreeMap and NavigableMap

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

### 5.8. Comparable and Comparator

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

The Javadoc recommends that the natural ordering be **consistent with `equals`**: `a.compareTo(b) == 0` exactly when `a.equals(b)`. Break that and `TreeSet` and `HashSet` give different answers for the same data (like the `Member` example in 5.7). The traps of writing comparators (subtraction overflow, contract violations, `null`) are in [Basic algorithms (part 2)](/en/posts/thuat-toan-co-ban-phan-2).

### 5.9. Iterator, ListIterator and fail-fast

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

## 6. Inside the JDK (what senior interviews ask about)

### 6.1. How ArrayList grows

- `new ArrayList<>()` does **not** allocate 10 slots right away. It points at a shared empty array; the first `add` creates the real array with **capacity 10**. (The slides' "default is 10" is right about the number, but the allocation is lazy.)
- When it's full, the new capacity is about **1.5×** the old one: `old + (old >> 1)`. Then `Arrays.copyOf` moves the elements over.
- Since capacity grows geometrically, the total copying cost over n appends is still O(n), so appending is **O(1) amortized**. A single `add` can still cost O(n) when it triggers a resize; in latency-sensitive code that's a visible spike.
- If you know the size up front, say so: `new ArrayList<>(expectedSize)` or `ensureCapacity(n)` avoids repeated resizing.
- `trimToSize()` shrinks the backing array to exactly `size` to save memory.
- `remove(index)` shifts with `System.arraycopy` and then sets the last slot to `null` so the GC can reclaim the object. Forgetting that `null` is a textbook **memory leak** when you write your own data structure.
- `ArrayList` tracks a `modCount`; its iterators check it to detect modification during iteration and throw `ConcurrentModificationException`. That's a **fail-fast** bug detector, not a synchronization mechanism, so don't rely on it for thread safety.
- `ArrayList` is **not thread-safe**. For concurrent use, consider `Collections.synchronizedList`, `CopyOnWriteArrayList` (many reads, very few writes), or redesign so the list isn't shared.

### 6.2. LinkedList in the JDK

- It's a **doubly linked list** that implements both `List` and `Deque`.
- `get(i)` starts from whichever end is closer: from `first` if `i < size/2`, otherwise from `last`. Still O(n).
- Every element is a `Node` object (item, next, prev): about 24 bytes per node with compressed oops, not counting the element itself. `ArrayList` spends just a 4-byte reference per element. More small objects also means more work for the GC.
- Its one real strength: inserting or removing **through a `ListIterator`** at the current position is O(1). For queues and stacks, `ArrayDeque` is better.

### 6.3. Don't use `Stack`, use `ArrayDeque`

:::tradeoff[`java.util.Stack` vs `ArrayDeque` as a stack]{level=mid}
`java.util.Stack` is a Java 1.0 leftover:

- It extends `Vector`, so every method is `synchronized`: you pay for locking even on a single thread.
- Being a `Vector`, it exposes `get(i)`, `add(i, e)`, `remove(i)` and friends, which break the LIFO abstraction.
- The JDK's own Javadoc recommends `Deque` instead.

`ArrayDeque` is a resizable **circular array** with `head` and `tail` indices. Adding and removing at either end is O(1) amortized, with no node objects and good cache behavior. Two caveats: `ArrayDeque` **rejects `null`** (because `null` is how `poll`/`peek` signal "empty"), and it isn't thread-safe.
:::

```java
Deque<Integer> stack = new ArrayDeque<>();
stack.push(1);         // addFirst
stack.pop();           // removeFirst

Deque<Integer> queue = new ArrayDeque<>();
queue.offer(1);        // addLast
queue.poll();          // pollFirst
```

:::tradeoff[Bounded vs unbounded queues for producer/consumer]{level=senior}
For concurrency: `ArrayBlockingQueue` (bounded, one lock), `LinkedBlockingQueue` (separate put/take locks), `ConcurrentLinkedQueue`/`ConcurrentLinkedDeque` (lock-free). In production, prefer a **bounded** queue so you get backpressure instead of an `OutOfMemoryError` when consumers fall behind producers.
:::

### 6.4. How HashMap works

```mermaid
flowchart LR
  K["key.hashCode()"] --> M["h ^ (h >>> 16)"]
  M --> I["index = hash & (n - 1)"]
  I --> T["table[index]"]
  T --> B1["Node(k1,v1)"] --> B2["Node(k2,v2)"]
  T -. "bucket >= 8 nodes and table >= 64" .-> RB["Red-black tree"]
```

- Internally it's an array `table` of **buckets**. The default capacity is 16 and it's always a power of two, so the index is a cheap bitwise AND, `hash & (n - 1)`, instead of `%`.
- The hash gets "spread" with `h ^ (h >>> 16)` so the high bits also influence the index.
- Keys that land in the same bucket (collisions) are chained in a linked list. Since **Java 8**, once a bucket reaches 8 nodes **and** the table has at least 64 slots, that bucket becomes a **red-black tree**, cutting the worst case from O(n) to O(log n). If the table is still smaller than 64, HashMap resizes instead of treeifying.
- The default **load factor** is 0.75: when `size > capacity * 0.75`, the table **doubles** and entries are redistributed. Each entry either keeps its index or moves by exactly `oldCapacity`.
- `get`/`put` are O(1) on average, provided `hashCode` spreads well. A `hashCode()` that returns a constant piles every key into one bucket.
- It allows **one** `null` key (stored in bucket 0) and any number of `null` values.
- **Not thread-safe.** Concurrent `put`s can lose data (before Java 8 a concurrent resize could even create an infinite loop). Use `ConcurrentHashMap`.
- **Never use a mutable object as a key**: change a field that feeds `hashCode` after the `put` and you'll never `get` it back. Records and `String` make good keys because they're immutable.
- `HashSet` is really a `HashMap` whose values are a dummy object.
- `LinkedHashMap` keeps insertion order; construct it with `accessOrder = true` and override `removeEldestEntry` and you have a simple **LRU cache**. `TreeMap` is a red-black tree with O(log n) operations plus `floorKey`, `ceilingKey`, `subMap`.

### 6.5. Java 21: Sequenced Collections

:::til[Java 21 Sequenced Collections: `getFirst()`, `getLast()`, `reversed()`]{level=mid}
Java 21 (JEP 431) added the `SequencedCollection` interface with `getFirst()`, `getLast()`, `addFirst()`, `addLast()`, `removeFirst()`, `removeLast()` and `reversed()`. `List`, `Deque` and `LinkedHashSet` all get them, so on Java 21 you can write `list.getLast()` instead of `list.get(list.size() - 1)`. Fun fact: the course's build-your-own ArrayList/LinkedList homework asks you to write exactly these methods yourself.
:::

### 6.6. Big-O cheat sheet

| Structure | Index access | Search by value | Add first | Add last | Insert/remove middle | Remove first | Remove last |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `int[]` | O(1) | O(n) | n/a | n/a | n/a | n/a | n/a |
| `ArrayList` | O(1) | O(n) | O(n) | O(1)* | O(n) | O(n) | O(1) |
| `LinkedList` | O(n) | O(n) | O(1) | O(1) | O(n) find + O(1) link | O(1) | O(1) |
| `ArrayDeque` | n/a | O(n) | O(1)* | O(1)* | n/a | O(1) | O(1) |
| `PriorityQueue` | n/a | O(n) | `offer` O(log n) | | | `poll` O(log n) | |
| `HashMap`/`HashSet` | n/a | O(1) avg, O(log n) worst (Java 8+) | | `put` O(1) avg | | `remove` O(1) avg | |
| `TreeMap`/`TreeSet` | n/a | O(log n) | | `put` O(log n) | | `remove` O(log n) | |

\* amortized.

A few small things people forget:

:::pitfall[`List.of` is immutable and `Arrays.asList` is fixed-size]{level=junior}
- `List.of(...)` returns an **immutable** list: `add` throws `UnsupportedOperationException`, and `null` isn't allowed.
- `Arrays.asList(...)` returns a **fixed-size** list backed by the original array: `set` works, `add`/`remove` don't, and writing to the list writes to the array.
:::
- For lots of `int`s, an `ArrayList<Integer>` costs several times more than an `int[]` because of boxing (each `Integer` is a ~16-byte object). Number-crunching code should use primitive arrays or `IntStream`.

## Exercises

### Exercises 1 and 2: Stack and queue quizzes

**Stack:** create an empty stack, push 18, 2, 6; pop and print; push 17; pop and print; print peek; print size.

- After three pushes: `[18, 2, 6]` (6 on top). Pop → **6**.
- Push 17: `[18, 2, 17]`. Pop → **17**.
- Peek → **2**. Size → **2**.
- Answer: **6, 17, 2, 2**, i.e. option B.

**Queue:** enqueue 11, 2, 16; dequeue and print; enqueue 17; dequeue and print; print peek; print size.

- After three enqueues: `[11, 2, 16]` (11 at the front). Dequeue → **11**.
- Enqueue 17: `[2, 16, 17]`. Dequeue → **2**.
- Peek → **16**. Size → **2**.
- Answer: **11, 2, 16, 2**, i.e. option C.

I re-ran both with `ArrayDeque` to double-check.

### Exercise 3: Build your own ArrayList and add more methods

Task: starting from the hand-written ArrayList in the lesson, add `clear`, `contains`, `get`, `indexOf`, `lastIndexOf`, `set`, `trimToSize`, `addFirst`, `addLast`, `removeFirst`, `removeLast`, `getFirst`, `getLast`.

:::pitfall[A hand-written ArrayList must compare `size` with `array.length`, not a separate `capacity` field]{level=junior}
In the slides' hand-written ArrayList, the `capacity` field is declared but never assigned, so it's always 0. On the first `add`, `isFull()` returns `true` (0 == 0) and the array is replaced with a **one-element** array; from then on `isFull()` is always `false` (size ≠ 0), so the second `add` throws `ArrayIndexOutOfBoundsException`. The fix is to compare `size` with `array.length` and drop the `capacity` field. It's also better to use a generic `<E>` instead of `Object`, and to throw an exception instead of printing "Index is invalid" and silently carrying on.
:::

My solution (generic, tested):

```java
import java.util.Arrays;
import java.util.NoSuchElementException;
import java.util.Objects;

public class MyArrayList<E> {
    private static final int DEFAULT_CAPACITY = 10;
    private Object[] data;
    private int size;

    public MyArrayList() { this(DEFAULT_CAPACITY); }

    public MyArrayList(int initialCapacity) {
        if (initialCapacity < 0) throw new IllegalArgumentException("capacity < 0");
        data = new Object[initialCapacity];
    }

    public int size() { return size; }
    public boolean isEmpty() { return size == 0; }

    private void growIfFull() {
        if (size == data.length) {
            // grow ~1.5x like the JDK; max(...) handles capacity 0 or 1
            int newCap = Math.max(DEFAULT_CAPACITY, data.length + (data.length >> 1));
            data = Arrays.copyOf(data, newCap);
        }
    }

    private void checkIndex(int index) {
        if (index < 0 || index >= size)
            throw new IndexOutOfBoundsException("index=" + index + ", size=" + size);
    }

    public void add(E e) { add(size, e); }

    public void add(int index, E e) {
        if (index < 0 || index > size)        // index == size means append
            throw new IndexOutOfBoundsException("index=" + index + ", size=" + size);
        growIfFull();
        System.arraycopy(data, index, data, index + 1, size - index);
        data[index] = e;
        size++;
    }

    @SuppressWarnings("unchecked")
    public E get(int index) {
        checkIndex(index);
        return (E) data[index];
    }

    public E set(int index, E e) {
        E old = get(index);
        data[index] = e;
        return old;
    }

    public E remove(int index) {
        E old = get(index);
        System.arraycopy(data, index + 1, data, index, size - index - 1);
        data[--size] = null;                   // drop the stale reference -> no leak
        return old;
    }

    public int indexOf(Object o) {
        for (int i = 0; i < size; i++)
            if (Objects.equals(o, data[i])) return i;   // null-safe
        return -1;
    }

    public int lastIndexOf(Object o) {
        for (int i = size - 1; i >= 0; i--)
            if (Objects.equals(o, data[i])) return i;
        return -1;
    }

    public boolean contains(Object o) { return indexOf(o) >= 0; }

    public void clear() {
        data = new Object[DEFAULT_CAPACITY];   // the task asks to reset to the default size
        size = 0;
    }

    public void trimToSize() {
        if (data.length > size) data = Arrays.copyOf(data, size);
    }

    public void addFirst(E e) { add(0, e); }        // O(n)
    public void addLast(E e)  { add(size, e); }     // O(1) amortized
    public E removeFirst() { requireNotEmpty(); return remove(0); }
    public E removeLast()  { requireNotEmpty(); return remove(size - 1); }
    public E getFirst()    { requireNotEmpty(); return get(0); }
    public E getLast()     { requireNotEmpty(); return get(size - 1); }

    private void requireNotEmpty() {
        if (size == 0) throw new NoSuchElementException("list is empty");
    }
}
```

Quick notes:

- `System.arraycopy` handles overlapping source and destination correctly, so it's the right tool both for shifting right (insert) and shifting left (remove), instead of a hand-written loop.
- `getFirst` on an empty list throws `NoSuchElementException`, matching `ArrayList.getFirst()` in Java 21.
- `Objects.equals` makes `indexOf(null)` work.

### Exercise 4: Build your own LinkedList and add more methods

Task: starting from the lesson's singly linked list (with `head`, `tail`, `size`), add `clear`, `contains`, `indexOf`, `lastIndexOf`, `set`, `getFirst`, `getLast`.

:::pitfall[Common bugs in a hand-written singly linked list]{level=junior}
The slides' singly linked list (with `head`, `tail`, `size`) has a few mistakes worth learning from:
- `addLast` calls `get(size - 1)` to find the last node (O(n)) even though `tail` is right there (O(1)).
- `removeLast` on a one-element list calls `get(-1)`, which returns `null`, which leads to a `NullPointerException`.
- `remove(i)` finds `Node(i-1)` and then walks the list again from the start to find `Node(i+1)`, which is simply `node(i-1).next.next`. And if the last node is removed through the "middle" branch, `tail` isn't updated.
- `show()` calls `get(i)` inside a loop, which makes it **O(n²)**. You always traverse a linked list by following `next`.
- The `Node` class has no `Node(e)` constructor, yet the code calls `new Node(e)`.
:::

```java
import java.util.NoSuchElementException;
import java.util.Objects;

public class MyLinkedList<E> {
    private static final class Node<E> {
        E data;
        Node<E> next;
        Node(E data) { this.data = data; }
    }

    private Node<E> head;
    private Node<E> tail;
    private int size;

    public int size() { return size; }

    private Node<E> node(int index) {
        if (index < 0 || index >= size)
            throw new IndexOutOfBoundsException("index=" + index + ", size=" + size);
        Node<E> cur = head;
        for (int i = 0; i < index; i++) cur = cur.next;
        return cur;
    }

    public void addFirst(E e) {
        Node<E> n = new Node<>(e);
        n.next = head;
        head = n;
        if (tail == null) tail = n;     // the list was empty
        size++;
    }

    public void addLast(E e) {          // O(1) thanks to tail
        Node<E> n = new Node<>(e);
        if (tail == null) {
            head = tail = n;
        } else {
            tail.next = n;
            tail = n;
        }
        size++;
    }

    public void add(int index, E e) {
        if (index < 0 || index > size)
            throw new IndexOutOfBoundsException("index=" + index + ", size=" + size);
        if (index == 0)    { addFirst(e); return; }
        if (index == size) { addLast(e);  return; }
        Node<E> prev = node(index - 1);
        Node<E> n = new Node<>(e);
        n.next = prev.next;             // link the new node to the rest FIRST
        prev.next = n;                  // then repoint prev
        size++;
    }

    public E removeFirst() {
        if (head == null) throw new NoSuchElementException();
        E val = head.data;
        head = head.next;
        if (head == null) tail = null;  // we just removed the only element
        size--;
        return val;
    }

    public E removeLast() {             // still O(n): a singly list must find the second-to-last node
        if (size <= 1) return removeFirst();
        Node<E> prev = node(size - 2);
        E val = tail.data;
        prev.next = null;
        tail = prev;
        size--;
        return val;
    }

    public E remove(int index) {
        if (index == 0) return removeFirst();
        Node<E> prev = node(index - 1);
        Node<E> target = prev.next;
        if (target == null) throw new IndexOutOfBoundsException("index=" + index);
        prev.next = target.next;
        if (target == tail) tail = prev;
        size--;
        return target.data;
    }

    public E get(int index) { return node(index).data; }

    public E set(int index, E e) {
        Node<E> n = node(index);
        E old = n.data;
        n.data = e;
        return old;
    }

    public int indexOf(Object o) {
        int i = 0;
        for (Node<E> cur = head; cur != null; cur = cur.next, i++)
            if (Objects.equals(o, cur.data)) return i;
        return -1;
    }

    public int lastIndexOf(Object o) {  // can't walk backwards: one pass, remember the last match
        int i = 0, last = -1;
        for (Node<E> cur = head; cur != null; cur = cur.next, i++)
            if (Objects.equals(o, cur.data)) last = i;
        return last;
    }

    public boolean contains(Object o) { return indexOf(o) >= 0; }

    public void clear() {
        head = tail = null;             // nothing references the nodes now; the GC cleans up
        size = 0;
    }

    public E getFirst() {
        if (head == null) throw new NoSuchElementException();
        return head.data;
    }

    public E getLast() {
        if (tail == null) throw new NoSuchElementException();
        return tail.data;
    }

    @Override
    public String toString() {          // O(n): follow next instead of calling get(i)
        StringBuilder sb = new StringBuilder("[");
        for (Node<E> cur = head; cur != null; cur = cur.next) {
            sb.append(cur.data);
            if (cur.next != null) sb.append(" -> ");
        }
        return sb.append("]").toString();
    }
}
```

The task says `clear()` should "reset to the default size", but a linked list has no capacity, so dropping the references is all it takes.

### Exercise 5: Manage a list of numbers with ArrayList

Task: a program that lets the user add, update, delete and view a collection of numbers.

```java
import java.util.ArrayList;
import java.util.List;
import java.util.Scanner;

public class NumberManager {
    public static void main(String[] args) {
        List<Integer> numbers = new ArrayList<>();
        Scanner in = new Scanner(System.in);
        while (true) {
            System.out.print("1-Add 2-Update 3-Delete 4-Show 0-Exit: ");
            int choice = in.nextInt();
            switch (choice) {
                case 1 -> {
                    System.out.print("Value: ");
                    numbers.add(in.nextInt());
                }
                case 2 -> {
                    System.out.print("Index and new value: ");
                    int idx = in.nextInt(), val = in.nextInt();
                    if (idx >= 0 && idx < numbers.size()) numbers.set(idx, val);
                    else System.out.println("Invalid index");
                }
                case 3 -> {
                    System.out.print("Value to delete: ");
                    // box it so we call remove(Object), not remove(int index)
                    boolean removed = numbers.remove(Integer.valueOf(in.nextInt()));
                    System.out.println(removed ? "Deleted" : "Not found");
                }
                case 4 -> System.out.println(numbers);
                case 0 -> { return; }
                default -> System.out.println("Unknown option");
            }
        }
    }
}
```

### Exercise 6: Count word frequency with HashMap

Task: read a paragraph, count how many times each word appears and print the result.

```java
static Map<String, Integer> countWords(String text) {
    Map<String, Integer> counts = new TreeMap<>();      // TreeMap so the output is alphabetical
    for (String word : text.toLowerCase().split("[^\\p{L}\\p{N}]+")) {
        if (word.isEmpty()) continue;
        counts.merge(word, 1, Integer::sum);           // absent -> 1, present -> +1
    }
    return counts;
}
// "Java is fun. Java, is it? fun fun" -> {fun=3, is=2, it=1, java=2}
```

Things to watch: normalize case, split on anything that **isn't** a letter or digit (`\p{L}` also matches accented letters), and use `merge` instead of a `containsKey` + `put` pair. If you only need counts and not ordering, `HashMap` is faster. With streams: `Collectors.groupingBy(w -> w, Collectors.counting())`.

### Exercise 7: Count distinct values with HashSet

Task: count how many different values a sequence contains, e.g. `1, 2, 2, 3, 4, 5, 4` has 5 distinct numbers.

```java
static int countDistinct(int[] nums) {
    Set<Integer> seen = new HashSet<>();
    for (int n : nums) seen.add(n);   // duplicate adds are ignored
    return seen.size();
}
// or: Arrays.stream(nums).distinct().count()
```

O(n) time, O(n) extra memory. If extra memory isn't allowed, sort and count how often the value changes: O(n log n).

### Exercise 8: Reverse a string with a stack

```java
static String reverse(String s) {
    Deque<Character> stack = new ArrayDeque<>();
    for (char c : s.toCharArray()) stack.push(c);
    StringBuilder sb = new StringBuilder(s.length());
    while (!stack.isEmpty()) sb.append(stack.pop());
    return sb.toString();
}
```

This is LIFO practice; in real code just use `new StringBuilder(s).reverse()`.

:::pitfall[Reversing a string `char` by `char` breaks emoji (surrogate pairs)]{level=mid}
Reversing a string `char` by `char` (e.g. pushing each `char` onto a stack and popping them) breaks characters outside the BMP such as emoji (surrogate pairs), whereas `StringBuilder.reverse()` handles them correctly.
:::

### Exercise 9: Print numbers in input order with a queue

```java
Scanner in = new Scanner(System.in);
int n = in.nextInt();
Queue<Integer> queue = new ArrayDeque<>();
for (int i = 0; i < n; i++) queue.offer(in.nextInt());
while (!queue.isEmpty()) System.out.print(queue.poll() + " ");
```

FIFO, so the output order matches the input order.

## Interview questions

### Junior

:::interview[What's the difference between an array and an ArrayList?]{level=junior}
An array has a fixed length once created and can hold primitives (`int[]`). An ArrayList is a dynamic array wrapping an `Object[]`: it grows on its own, only holds objects (so `int` gets boxed to `Integer`), is generic, and comes with lots of convenience methods.
:::

:::interview[How do a stack and a queue differ? Give a use case for each.]{level=junior}
A stack is LIFO and you only work at the top: call stacks, undo, bracket matching, DFS. A queue is FIFO, adding at the rear and removing at the front: BFS, job queues, producer/consumer buffers.
:::

:::interview[Why is reading the i-th element O(1) for an array but O(n) for a linked list?]{level=junior}
An array is contiguous, so the address is just `base + i * size`. A linked list has no address formula; you follow `next` from `head` through i nodes.
:::

:::interview[Why must you override hashCode when you override equals?]{level=junior}
The contract says equal objects must have equal hash codes. HashMap/HashSet use `hashCode` to pick a bucket first and only then compare with `equals`. Override only `equals` and two "equal" objects can sit in different buckets, so a set holds duplicates and a map can't find your key.
:::

:::interview[What's the difference between Comparable and Comparator, and when do you use each?]{level=junior}
`Comparable` (`compareTo`) is the natural ordering inside the class, one per class, as in `String`, `Integer` or `LocalDate`. `Comparator` (`compare`) is an external ordering; you can have many, and they work for classes you can't modify. Implement `Comparable` for an obvious order; use `Comparator.comparing(...).thenComparing(...)` for orders that depend on the business rule or the screen.
:::

### Mid

:::interview[How does ArrayList grow, and why is add O(1) amortized?]{level=mid}
The default constructor starts with an empty array; the first add allocates 10 slots. When full, it allocates a new array about 1.5× bigger and copies over. Because capacity grows geometrically, the total copying across n adds is bounded by a constant times n, so each add averages O(1), even though a single add can be O(n).
:::

:::interview[When is LinkedList actually better than ArrayList?]{level=mid}
Rarely. Mainly when you insert or remove a lot in the middle through a `ListIterator` that's already positioned there, or need cheap head operations and don't want `ArrayDeque`. In most benchmarks ArrayList wins thanks to cache locality and fewer objects; LinkedList carries ~24 bytes of overhead per node and makes the GC work harder.
:::

:::interview[When does ConcurrentModificationException happen, and how do you avoid it?]{level=mid}
When a collection is structurally modified (add/remove) while you're iterating over it, even on a single thread, e.g. `list.remove(x)` inside an enhanced for loop. The iterator compares `modCount` against what it expects and throws (fail-fast). Fix it with `iterator.remove()`, `removeIf`, iterating over a copy, or a concurrent collection.
:::

:::interview[You add two different objects to a `TreeSet`, yet `size()` is 1. Why?]{level=mid}
`TreeSet`/`TreeMap` detect duplicates with `compareTo` or the Comparator; they never call `equals`/`hashCode`. If the ordering compares only some fields (say age, then name), two objects with different ids but the same age and name compare as `0`, and the second is silently dropped. Fix it by adding a final tie-breaker (`thenComparingInt(Member::id)`) so the ordering is consistent with `equals`.
:::

:::interview[What's the difference between fail-fast and fail-safe iterators?]{level=mid}
Fail-fast iterators (`ArrayList`, `HashMap`) check `modCount` and throw `ConcurrentModificationException` when the collection is changed other than through the iterator; it's best effort only. "Fail-safe" is an informal name for two kinds: weakly consistent (`ConcurrentHashMap`: never throws, may or may not see newer changes) and snapshot (`CopyOnWriteArrayList`: iterates over a copy, every write copies the whole array). Choose by read/write ratio and whether multiple threads are involved.
:::

:::interview[Why use ArrayDeque instead of Stack?]{level=mid}
`Stack` extends `Vector`: every method is synchronized (needless overhead), and it exposes index-based methods that break LIFO. `ArrayDeque` is a circular array with O(1) amortized push/pop, no locking and no node allocation. The Javadoc itself recommends `Deque`.
:::

:::interview[What's the difference between offer/poll/peek and add/remove/element?]{level=mid}
`offer/poll/peek` report failure through the return value (`false`/`null`); `add/remove/element` throw (`IllegalStateException`, `NoSuchElementException`). Use the first group when a full or empty queue is a normal situation.
:::

### Senior

:::interview[Walk me through how HashMap works in Java 8+.]{level=senior}
A power-of-two array of buckets (16 by default). The hash is spread with `h ^ (h >>> 16)` and the index is `hash & (n-1)`. Collisions chain in a list; once a bucket hits 8 nodes and the table has at least 64 slots it becomes a red-black tree (O(log n) worst case), and it turns back into a list at 6. When size exceeds `capacity * 0.75` the table doubles and entries are split. Not thread-safe; allows one null key.
:::

:::interview[What goes wrong if you use a mutable object as a HashMap key?]{level=senior}
If a field that feeds `hashCode` changes after the put, the entry stays in its old bucket while `get` computes a new one, so it's never found. The entry becomes unreachable garbage that still takes memory, i.e. a leak. Use immutable keys (String, records, Long).
:::

:::interview[Why can cache locality matter more than Big-O?]{level=senior}
Big-O ignores constants. A cache miss costs around 100 ns versus about 1 ns for an L1 hit. Scanning a contiguous array uses whole 64-byte cache lines and the prefetcher; walking a linked list is pointer chasing where each step can miss. That's why ArrayList's O(n) middle insert (one contiguous `arraycopy`) often beats the O(n) *walk* to the insertion point in a LinkedList, even though both are O(n).
:::

:::interview[Which queue would you use for producer/consumer in production, and why bounded?]{level=senior}
`ArrayBlockingQueue` or `LinkedBlockingQueue` **with a capacity**. An unbounded queue hides the fact that consumers are slower than producers until the heap fills up and you hit `OutOfMemoryError`. A bounded queue creates backpressure: producers block or get `false` from `offer`, so you can reject requests, shed load or scale consumers. Note that `Executors.newFixedThreadPool` uses an unbounded `LinkedBlockingQueue`, which is a common trap.
:::

:::interview[How would you build an LRU cache with Java Collections?]{level=senior}
Use `new LinkedHashMap<>(capacity, 0.75f, true)` (access order, so every get moves the entry to the end) and override `removeEldestEntry` to return `size() > capacity`. Get and put are O(1). From scratch, combine a HashMap (key → node) with a doubly linked list. For concurrent access you need locking, or a library like Caffeine.
:::

:::interview[Removing the second-to-last element of an `ArrayList` inside a for-each doesn't throw `ConcurrentModificationException`. Why?]{level=senior}
A for-each calls `hasNext()` before `next()`, and the `ArrayList` iterator's `hasNext()` is just `cursor != size`. Removing the second-to-last element shrinks `size` to exactly `cursor`, so `hasNext()` returns `false` and the loop stops before `next()` can check `modCount`. No exception, but the last element is skipped. The lesson: fail-fast is best effort; use `iterator.remove()` or `removeIf`.
:::

## Useful phrases for interviews

- "The main trade-off here is **random access versus cheap insertion**: arrays give you O(1) reads, linked lists give you O(1) inserts once you have the node."
- "On paper both are O(n), but **in practice** the array wins because of cache locality."
- "Appending is **amortized** constant time; the occasional resize is O(n), but it's spread across all the cheap appends."
- "I'd **default to** ArrayList and only switch if profiling shows a real problem."
- "Under the hood, HashMap **hashes the key to a bucket** and falls back to a tree when a bucket gets too crowded."
- "The **contract between** equals and hashCode is what makes hash-based collections work."
- "I'd **reach for** ArrayDeque here, since Stack is a legacy, synchronized class."
- "In production I'd **make the queue bounded** so we get backpressure instead of running out of memory."
- "That approach **breaks down when** keys are mutable, because the hash changes after insertion."
- "A TreeSet **decides uniqueness with compareTo**, so my comparator needs a final tie-breaker."
- "I'd use a TreeMap here because I need **range queries**, like the largest key below a threshold."
- "ConcurrentHashMap iterators are **weakly consistent**: they never throw, but they may not see the latest writes."

Notes based on the Fundamentals of Backend course (Ronin Engineer) and the Hỏi Dân IT Java Core material, plus my own research, rewritten in my own words.
