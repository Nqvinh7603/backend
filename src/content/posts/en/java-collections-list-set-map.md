---
title: "Java Collections: List, Set and Map"
description: "Why one removeAll call hangs a request for tens of seconds: choosing List, Set, Map or Queue by the operation you call most, a pick-the-collection table, equals and hashCode in a HashSet, unmodifiable collections (List.of, toList), and how to review collection code an AI wrote."
date: 2026-11-17
area: dsa
level: junior
kind: concept
series: backend-fundamentals
tags: [java-collections, arraylist, hashset, hashmap, equals-hashcode]
---

> **Data structures** series: [1. Arrays, linked lists, stacks, queues](/en/posts/cau-truc-du-lieu) · **2. List, Set, Map** · [3. TreeMap, Comparator, iterators](/en/posts/treemap-comparator-va-iterator) · [4. Inside ArrayList and HashMap](/en/posts/java-collections-ben-trong-jdk)

:::summary
```mermaid
flowchart LR
  Q{"Operation you call most"} -->|"by position, duplicates ok"| L["ArrayList"]
  Q -->|"have I seen it"| S["HashSet"]
  Q -->|"look up by key"| M["HashMap"]
  Q -->|"take items in turn"| D["ArrayDeque, PriorityQueue"]
  Q -->|"nearest, by range"| T["TreeMap, TreeSet"]
```

- Pick a collection by the operation you call most: `contains` is O(n) on an `ArrayList`, O(1) on average on a `HashSet`.
- Defaults: `ArrayList`, `HashSet`, `HashMap`, `ArrayDeque`; for insertion order use the `Linked...` version, for sorting the `Tree...` version.
- `HashSet`/`HashMap` use `hashCode` to pick a bucket and `equals` to decide duplicates: override both, on the same fields.
- `List.of`, `Map.of`, `stream().toList()` return unmodifiable collections: `add` throws `UnsupportedOperationException`.
- Remove while iterating with `removeIf`; `list.remove(1)` on a `List<Integer>` removes by index; `merge`/`computeIfAbsent` replace "`get`, check `null`, `put`".

**Read on if:** you are choosing a collection for a new feature, or about to review AI-written code that uses `List`, `Set` or `Map`.
:::

::::sheet
### Collection and Map
Java has two container families: **`Collection`** holds elements, **`Map`** holds key/value pairs (it doesn't extend `Collection`). Pick by the data: need order, need uniqueness, or need lookup by key.

| Interface | Traits | Common class |
| --- | --- | --- |
| `List` | Ordered, duplicates allowed | `ArrayList` |
| `Set` | No duplicates | `HashSet`, `TreeSet` |
| `Map` | Key/value, unique keys | `HashMap` |
| `Queue`/`Deque` | FIFO, LIFO, priority | `ArrayDeque`, `PriorityQueue` |

### ArrayList and safe removal
**`ArrayList`** is a dynamic array. Declare it by interface so swapping the implementation is a one-line change. To remove while iterating, use **`removeIf`** or `iterator.remove()`.

```java
List<Integer> list = new ArrayList<>();
for (Integer x : list) list.remove(x); // CME
list.removeIf(x -> x < 0);             // correct
list.remove(1);                // removes index 1
list.remove(Integer.valueOf(1)); // removes value 1
```

### How HashSet finds duplicates
`HashSet` is a `HashMap` using only keys: **`hashCode`** picks the bucket (a hash-table slot), **`equals`** decides duplicates. Your class must override both.

```mermaid
flowchart TD
  A["add(e)"] --> B["hashCode picks a bucket"]
  B --> C{"Bucket holds an element equal to e?"}
  C -->|yes| D["Not added, returns false"]
  C -->|no| E["Added to the bucket, returns true"]
```

### Choosing a Set
Default to **`HashSet`**; need insertion order, use **`LinkedHashSet`**; need sorting or range queries, use **`TreeSet`** (a red-black tree).

| Set | Iteration order | Cost |
| --- | --- | --- |
| `HashSet` | Not guaranteed | O(1) average |
| `LinkedHashSet` | Insertion order | O(1) average |
| `TreeSet` | Ascending | O(log n) |

### Compact Maps since Java 8
Replace "`get`, check `null`, `put`" with the newer methods. A function in `merge`/`compute` that returns `null` means **remove the entry**.

- `getOrDefault(k, 0)`: read only
- `merge(word, 1, Integer::sum)`: count occurrences
- `computeIfAbsent(k, x -> new ArrayList<>())`: create when missing
- Shared across threads: `ConcurrentHashMap`

### Remember
- `Map` doesn't extend `Collection`.
- Override `equals`, and you must override `hashCode`.
- Removing while iterating: `removeIf` or `iterator.remove()`.
- Wrap the `removeAll` argument in a `HashSet` to avoid O(n·m).
### Interview points
- Why override hashCode too? → Equal objects need equal hashes; bucket comes first.
- HashSet vs LinkedHashSet vs TreeSet? → Default Hash; insertion order Linked; sorted Tree.
- ConcurrentHashMap vs synchronizedMap? → Lock-free reads, writes lock one bucket.
### Common mistakes
- Forgetting `hashCode`, so a `HashSet` holds two "equal" objects.
- `list.remove(1)` on a `List<Integer>` removes an index, not the value.
- `Collections.copy` into an empty list: it needs size, capacity doesn't count.
::::

## 1. The real problem

A sync job calls `active.removeAll(cancelled)` on two `ArrayList`s of 100,000 elements. Each element of `active` rescans all of `cancelled`: about 10¹⁰ comparisons, and the request hangs for tens of seconds. Wrapping it as `new HashSet<>(cancelled)` cuts that to about 2·10⁵ operations.

## 2. Why the wrong collection is expensive

**Key idea:** each collection is built to answer **one** question fast; ask it a different one and it still answers correctly, just by scanning everything.

Picture it: a `List` is a numbered queue of people, a `Set` is a guest list (each person once), a `Map` is a phone book looked up by name.

```mermaid
flowchart TD
  C["Data"] --> A["Contiguous array: by position O(1)"]
  C --> H["Hash table: by value or key O(1)"]
  C --> T["Ordered tree: nearest, range O(log n)"]
  A --> X["asking 'is x here' scans all: O(n)"]
```

Every language has these three building blocks: Python `list`/`set`/`dict`, Go slices/`map`, JavaScript `Array`/`Set`/`Map`. `array.includes` inside a loop in Node is just as O(n²) as `List.contains` in Java.

| Operation | `ArrayList` | `HashSet`/`HashMap` | `TreeSet`/`TreeMap` |
| --- | --- | --- | --- |
| `get(i)` by position | O(1) | not available | not available |
| `contains`, `get(key)` | O(n) | O(1) average | O(log n) |
| Add/remove at the front | O(n) | O(1) | O(log n) |
| Iteration order | insertion order | not guaranteed | ascending |

## 3. Mental model

**Key idea:** ask "which operation runs most, do I need order, does anyone modify it", then look it up in the table. Declare variables with the interface (`List<String> x = new ArrayList<>()`) so changing your mind is a one-line edit.

| Need | Pick | Use when | Don't use when |
| --- | --- | --- | --- |
| Ordered sequence, duplicates allowed | `ArrayList` | iterating, index access, appending | you often ask "is x here" across many items |
| Unique, "have I seen it" | `HashSet` | blocklists, processed IDs | you need a stable iteration order |
| Unique, insertion order kept | `LinkedHashSet` | dedupe while keeping order, "recently viewed" | you need sorting by value |
| Lookup by key | `HashMap` | caches, counting, grouping by key | the key is a mutable object |
| Map keeping insertion order | `LinkedHashMap` | JSON output, LRU caches | you need sorting by key |
| Sorted, nearest, range | `TreeSet`, `TreeMap` ([part 3](/en/posts/treemap-comparator-va-iterator)) | leaderboards, fee tiers | you sort once just for printing |
| Queue, stack | `ArrayDeque` | FIFO, LIFO, one thread | many threads: `BlockingQueue` |
| By priority | `PriorityQueue` | priority jobs, top-k | you need to iterate in sorted order |
| Constants, values handed out | `List.of`, `Map.of`, `List.copyOf` | nobody may modify it | the caller needs `add` |
| Many threads writing | `ConcurrentHashMap` | shared caches, counters | one thread: `HashMap` is enough |

`Map` does not extend `Collection`. `java.util.Stack` is a legacy class extending `Vector`: use `ArrayDeque` instead.

## 4. In Java

**Key idea:** most collection bugs live in four lines: `equals`/`hashCode`, removing while iterating, `remove(int)` and unmodifiable collections.

```java
List<String> names = new ArrayList<>(List.of("An", "Binh", "Chi")); // interface on the left
names.removeIf(n -> n.startsWith("B"));          // remove while iterating: correct
List<Integer> ids = new ArrayList<>(List.of(5, 1, 7));
ids.remove(1);                                   // removes index 1 -> [5, 7]
ids.remove(Integer.valueOf(7));                  // removes value 7 -> [5]

record Email(String value) {}                    // a record generates equals/hashCode
Set<Email> emails = new HashSet<>();
emails.add(new Email("a@x.com"));
emails.add(new Email("a@x.com"));                // false: size() is still 1

Map<String, Integer> counts = new HashMap<>();
counts.merge("java", 1, Integer::sum);           // absent -> 1, present -> +1

List<String> fixed = List.of("a", "b");
fixed.add("c");                                  // UnsupportedOperationException
```

Other languages: Go has no set type, use `map[K]struct{}`; C# has `List<T>`, `HashSet<T>`, `Dictionary<K,V>`; Node.js `Set` and `Map` compare keys with `===`, so two objects with the same content are still two keys.

::::deep[Unmodifiable collections: List.of, Map.of, toList and views]
- `List.of`, `List.copyOf`, `Set.of`, `Map.of` return **unmodifiable** collections: every mutator (`add`, `remove`, `set`, `put`) always throws `UnsupportedOperationException`. The elements don't become immutable: a list of mutable objects can still appear to change.
- They **reject `null`**: `List.of("a", null)` throws `NullPointerException`, and so does `List.of(...).contains(null)`.
- `Map.of` throws `IllegalArgumentException` on duplicate keys and takes at most 10 pairs (for more, use `Map.ofEntries(entry(k, v), ...)`). The iteration order is **unspecified and subject to change**, so don't write tests that depend on the printed order of `Map.of`/`Set.of`.
- `stream().toList()` (Java 16+) returns an unmodifiable list; `Collectors.toList()` makes no promise about the returned type. For a mutable list use `Collectors.toCollection(ArrayList::new)` or `new ArrayList<>(...)`.
- `Collections.unmodifiableList(list)` is a **view**: you can't modify through it, but whoever holds the original `list` can, and the view sees it. `List.copyOf(list)` is an independent copy.
::::

::::deep[Java 21: SequencedCollection]
Since Java 21 ([JEP 431](https://openjdk.org/jeps/431)), `List`, `Deque`, `LinkedHashSet` and `SortedSet` all implement `SequencedCollection`: `getFirst()`, `getLast()`, `addFirst()`, `addLast()`, `removeFirst()`, `removeLast()` and `reversed()` (a reverse-ordered view). `list.getFirst()` replaces `list.get(0)`, `list.getLast()` replaces `list.get(list.size() - 1)`; on an empty collection they throw `NoSuchElementException`.

`LinkedHashSet.addFirst(e)` **relocates** `e` to the front if it's already there, while `add(e)` leaves the order unchanged. The map side is `SequencedMap` (`LinkedHashMap`, `TreeMap`), covered in [part 3](/en/posts/treemap-comparator-va-iterator).
::::

::::deep[The Collections Framework diagram and when to use each interface]
A `Collection` holds a group of elements, a `Map` holds key/value pairs and does **not** extend `Collection`; pick by whether you need order, uniqueness or lookup by key.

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

| Interface | What it guarantees | Usual class |
| --- | --- | --- |
| `List` | Ordered, indexed, duplicates allowed | `ArrayList` |
| `Set` | No duplicates (by `equals` or by `compareTo`) | `HashSet`, `LinkedHashSet`, `TreeSet` |
| `Map` | Key/value pairs, unique keys | `HashMap`, `LinkedHashMap`, `TreeMap` |
| `Queue`/`Deque` | Removal in FIFO, LIFO or priority order | `ArrayDeque`, `PriorityQueue` |

Declare variables with the **interface** (`List<String> names = new ArrayList<>()`): switching implementations (say, to `CopyOnWriteArrayList`) is a one-line change.

**When to use each interface**

| Interface | Use it when | Real-world example |
| --- | --- | --- |
| `List` | You need insertion order or access by position | Students in sign-up order |
| `Set` | You need uniqueness or "have I seen this?" | Registered emails, employee IDs |
| `Map` | You look things up by key | Phone book number → name, cart product ID → quantity |
| `Queue`/`Deque` | You process items one at a time | Outgoing email queue, "Back" history |

- Declaring with the interface means everything after that line depends only on the `List` contract, not the concrete class.
::::

::::deep[Collection and List]
`List` adds ordering and positional methods; the bulk operations (`addAll`, `removeAll`, `retainAll`...) do set algebra, but they modify the collection you call them on.

A bulk operation's `boolean` result means "did **this collection change**", not "did it succeed".

| Method | What it does | Set-theory equivalent |
| --- | --- | --- |
| `addAll(c)` | Adds every element of `c` | Union (for a `Set`) |
| `containsAll(c)` | Contains **every** element of `c`? (read-only) | Subset test |
| `removeAll(c)` | Removes every element found in `c` | Difference `A \ B` |
| `retainAll(c)` | Keeps only elements found in `c` | Intersection `A ∩ B` |

```java
List<String> backend  = new ArrayList<>(List.of("java", "sql", "git", "docker"));
List<String> frontend = List.of("js", "git", "docker", "css");

List<String> common = new ArrayList<>(backend);
common.retainAll(frontend);                         // true, common = [git, docker]

List<String> onlyBackend = new ArrayList<>(backend);
onlyBackend.removeAll(new HashSet<>(frontend));     // [java, sql]

backend.containsAll(List.of("java", "git"));        // true

Object[] raw     = backend.toArray();                // Object[], can't be cast to String[]
String[] typed   = backend.toArray(new String[0]);   // String[]
String[] typed11 = backend.toArray(String[]::new);   // Java 11+, shorter

new ArrayList<>(List.of(1, 2)).equals(new LinkedList<>(List.of(1, 2))); // true: List compares elements in order
List.of(1, 2).equals(List.of(2, 1));                                     // false
```

Copy first if you need the original. `retainAll` on a `List.of(...)` (immutable) throws `UnsupportedOperationException`.

:::pitfall[`removeAll`/`retainAll` with a large List argument can be O(n·m)]{level=mid}
`a.removeAll(b)` calls `b.contains(x)` for every element of `a`: with `b` an `ArrayList` that's O(n·m), and two lists of 100,000 elements mean ~10¹⁰ comparisons. Wrap it in `new HashSet<>(b)`: O(n + m), provided `equals`/`hashCode` are correct. Same for `retainAll` and `containsAll`.
:::

**The rest of Collection and List**

- `Collection`: `add`, `remove`, `contains`, `size`, `isEmpty`, `iterator`, `stream`...
- `List` adds: `get(i)`, `set(i, e)`, `add(i, e)`, `remove(i)`, `indexOf`, `lastIndexOf`, `subList`.

| Method | What it does |
| --- | --- |
| `clear()` | Removes everything |
| `toArray()` / `toArray(T[])` | Copies into an array |
| `equals(o)` | Compares contents per the subinterface's contract |

- Two 100,000-element lists through `removeAll` hang a request for tens of seconds; `new HashSet<>(b)` costs O(m) to build, O(1) per `contains`.
::::

::::deep[ArrayList]
A dynamic array (grows itself when full) implementing `List`; there are four ways to iterate, and to remove while iterating use only `iterator.remove()` or `removeIf`.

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
Calling `names.remove(...)` inside an enhanced for loop over an `ArrayList` is the bug; use `iterator.remove()` or `names.removeIf(n -> n.startsWith("B"))`.
:::

:::pitfall[`list.remove(1)` on a `List<Integer>` removes by index, not by value]{level=junior}
`list.remove(1)` removes the element at **index 1**; `list.remove(Integer.valueOf(1))` removes the **value 1**.
:::
::::

::::deep[The Collections utility class]
`java.util.Collections` (with an **s**) is a static toolbox: sort, reverse, shuffle, min/max, count, and wrap a list as read-only or synchronized.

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

**More methods: reverseOrder, binarySearch, copy, fill, disjoint**

```java
List<Integer> nums = new ArrayList<>(List.of(5, 1, 4, 2, 3));
Collections.sort(nums, Collections.reverseOrder());   // [5, 4, 3, 2, 1], sort with a Comparator
int min = Collections.min(nums);                      // 1 (min/max also take a Comparator)
String shortest = Collections.min(List.of("pear", "fig", "banana"),
                                  Comparator.comparing(String::length)); // "fig"

Collections.sort(nums);                               // [1, 2, 3, 4, 5]
int idx = Collections.binarySearch(nums, 4);          // 3; the list must already be sorted
int miss = Collections.binarySearch(nums, 9);         // -6 = -(insertion point) - 1

List<Integer> dest = new ArrayList<>(Collections.nCopies(nums.size(), 0));
Collections.copy(dest, nums);                         // dest = [1, 2, 3, 4, 5]
Collections.fill(dest, -1);                           // [-1, -1, -1, -1, -1]
boolean noCommon = Collections.disjoint(List.of(1, 2), Set.of(3, 4)); // true: no element in common
```

- `Collections.sort(list, comparator)` is the same as `list.sort(comparator)`; since Java 8 prefer the latter. Under the hood it's TimSort, which is stable (equal elements keep their order); see [merge sort and quick sort](/en/posts/thuat-toan-co-ban-phan-2).
- `Collections.reverseOrder()` returns a **Comparator** that reverses natural ordering; `reverseOrder(cmp)` reverses an existing comparator. Don't confuse it with `Collections.reverse(list)`, which flips element positions.
- `Collections.binarySearch` is only correct on a list sorted in the same order; the algorithm is in [binary search](/en/posts/de-quy-va-tim-kiem-nhi-phan).

:::pitfall[`Collections.copy` needs a destination with enough **size**; capacity doesn't count]{level=junior}
`Collections.copy(dest, src)` overwrites positions with `dest.set(i, ...)`, so you need `dest.size()` ≥ `src.size()`. `new ArrayList<>(10)` has a **capacity** of 10 but a size of 0, so `Collections.copy(new ArrayList<>(10), src)` throws `IndexOutOfBoundsException: Source does not fit in dest`. For a fresh copy write `new ArrayList<>(src)` or `List.copyOf(src)` (immutable); use `copy` only when you really mean to overwrite a list that already has elements.
:::
::::

::::deep[The Stack class and Queue]
`java.util.Stack` (`push`, `pop`, `peek`, `empty`, `search`) is a legacy Java 1.0 class extending `Vector`; `Queue` is an interface, usually `ArrayDeque`, `LinkedList` or `PriorityQueue`.

```java
Stack<Integer> st = new Stack<>();
st.push(1); st.push(2); st.push(3);   // 3 is on top
st.search(3);   // 1  (the top is distance 1, counting from 1)
st.search(1);   // 3  (the bottom)
st.search(9);   // -1 (absent)
st.empty();     // false, the legacy name from Java 1.0
st.isEmpty();   // false, inherited from Vector, same meaning
```

:::til[`Stack.search` returns a 1-based distance from the top, not an index]{level=junior}
`search(o)` returns where `o` sits counting from the **top**, starting at **1** (absent: `-1`). After `push(1)`, `push(2)`, `push(3)`: `search(3) == 1`, `search(1) == 3`, but `indexOf(3) == 2` (from `Vector`, counting from the bottom, from 0).
:::

- `PriorityQueue` removes by priority, not FIFO; concurrency has the `BlockingQueue` family.

**More on Stack: empty, isEmpty, search**

- `empty()` is the legacy name, `isEmpty()` comes from `Vector`/`Collection`, same answer.
- `search` compares with `equals`. `ArrayDeque` has no `search`; use `contains` or walk it yourself.
::::

::::deep[Set and HashSet]
A `Set` never holds two elements with `e1.equals(e2)`; `HashSet` needs **both** `hashCode` (picks the bucket) and `equals` (decides duplicates) overridden.

:::pitfall[Overriding `equals` without `hashCode` lets a HashSet hold duplicates]{level=junior}
Two objects equal by `equals()` but with different `hashCode()` land in different buckets, and the set keeps both.
:::

```java
// a record generates equals/hashCode from all its components
record Email(String value) {}

Set<Email> emails = new HashSet<>();
emails.add(new Email("a@x.com"));
emails.add(new Email("a@x.com"));
System.out.println(emails.size()); // 1
```

A `HashSet` is really a `HashMap` that only uses the keys, so `set.add(x)` goes through the four steps of `HashMap.put`:

| Step | What happens |
| --- | --- |
| 1 | `x.hashCode()` gives an integer |
| 2 | Turn it into a **bucket**; if empty, put `x` there, done |
| 3 | Bucket already holds elements (collision): walk them |
| 4 | If one `equals` `x`, **nothing is added** (`add` returns `false`); otherwise add it |

| | `HashSet` | `LinkedHashSet` | `TreeSet` |
| --- | --- | --- | --- |
| Inside | Hash table | Hash table + doubly linked list | Red-black tree |
| Iteration order | Not guaranteed | Insertion order | Ascending by `compareTo`/comparator |
| Duplicates decided by | `hashCode` + `equals` | `hashCode` + `equals` | `compareTo`/`compare` |
| `null` element | One | One | No (natural ordering throws `NullPointerException`) |
| `add`/`contains`/`remove` | O(1) average | O(1) average | O(log n) |

Default to `HashSet`; insertion order: `LinkedHashSet`; sorting or "smallest element above x": `TreeSet` ([part 3](/en/posts/treemap-comparator-va-iterator)).

**The myth "without hashCode every element lands in one bucket"**

That's wrong: `Object`'s default `hashCode` is based on identity and spreads objects out nicely. The real bug is that two objects that are **equal** by `equals` get different hashes, land in different buckets, and the set keeps **both**. The hash table details (bit mixing, treeification, resizing) are in [part 4](/en/posts/java-collections-ben-trong-jdk).
::::

::::deep[Map and HashMap]
A `Map` fetches a value by unique key, `HashMap` is the most used; since Java 8, `getOrDefault`, `putIfAbsent`, `merge`, `compute` and `computeIfAbsent` replace "`get`, check for `null`, then `put`".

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

| Detail people miss | Consequence |
| --- | --- |
| A `merge`/`compute`/`computeIfPresent` function returns `null` | **Removes** the entry: `merge("pear", -3, (a, b) -> a + b == 0 ? null : a + b)` removes `pear` once it reaches 0 |
| Iterating `keySet()` and calling `get(key)` | Hashes every key twice (`TreeMap`: another O(log n) lookup); use `entrySet()` or `forEach((k, v) -> ...)` |
| The `computeIfAbsent` function modifies the same map | `HashMap` throws `ConcurrentModificationException` since Java 9; compute the value first, then `put` it |

**Map methods and recursive computeIfAbsent**

- Key methods: `put`, `get`, `getOrDefault`, `containsKey`, `remove`, `keySet`, `values`, `entrySet`, `putIfAbsent`, `merge`, `computeIfAbsent`. How `HashMap` works inside (buckets, hashing, treeification, resizing) is in [part 4](/en/posts/java-collections-ben-trong-jdk).
- Classic case: memoizing a recursive Fibonacci with `memo.computeIfAbsent(n, k -> fib(k - 1) + fib(k - 2))` throws `ConcurrentModificationException` on a `HashMap` since Java 9; on a `ConcurrentHashMap` it may hang or throw `IllegalStateException`.
::::

## 5. Working with AI

**Key idea:** an AI picks collections out of habit (`List` for everything) and generates `equals`/`hashCode` fast; what you check yourself is the most frequent operation and the `equals`/`hashCode` contract.

**Delegate to the AI:** turning "`get`, check `null`, `put`" loops into `merge`/`computeIfAbsent`, generating `equals`/`hashCode` on the fields you name, writing tests with duplicates, `null`s and empty lists.

**Check yourself in AI-written code:**

- [ ] No `List.contains`, `indexOf` or `removeAll(List)` inside a loop over large data; a large `removeAll`/`retainAll` argument is wrapped in a `HashSet`.
- [ ] `equals` and `hashCode` use exactly the same set of fields; those fields have no setters.
- [ ] No `list.remove(...)` inside an enhanced for loop; removal uses `removeIf` or `iterator.remove()`.
- [ ] `remove(1)` on a `List<Integer>` deliberately removes an index, not a value.
- [ ] Collections from `List.of`, `Map.of`, `toList()` don't get `add`, `put` or `sort` called by a caller.
- [ ] Collections shared between requests (singleton beans) are concurrent ones, not `HashMap`/`ArrayList`.

**Sample prompt:**

```text
Here is the order processing service (code below). Real data: 2 million customers, 100,000 orders per run.
1. List every collection, the operation called most on each, and that operation's Big-O.
2. Point out any class used as a key or Set element whose equals/hashCode don't match.
3. Point out anywhere an unmodifiable collection (List.of, Map.of, toList()) is modified.
4. Propose replacement collections, with tests proving the results don't change.
Don't change the code until I agree with the list above.
```

## 6. Exercises for the AI era

**Key idea:** train three things: catch an `equals`/`hashCode` mismatch, choose among an AI's collection proposals, read an `UnsupportedOperationException` after a refactor.

### Exercise 1: Review an AI-written `Product` class

The AI generated the class below, described as "two products with the same id are one product, safe in a `HashSet`". Its test adds `new Product(1, "Laptop", 1500)` twice and `size()` is 1. Find the bug, name a test that proves it, then fix it.

```java
final class Product {
    private final int id;
    private String name;
    private double price;
    // constructor, getters, setters ...
    @Override public boolean equals(Object o) {
        return o instanceof Product p && p.id == id;
    }
    @Override public int hashCode() { return Objects.hash(id, name, price); }
}
```

::::deep[Solution to Exercise 1]
- The bug: `equals` uses `id`, but `hashCode` uses all three fields. Two products with the same id and different names are `equals` but hash differently, land in two buckets, and the set keeps both. That breaks the "equal objects have equal hashes" contract.
- A test that proves it: add `new Product(1, "Laptop", 1500)` then `new Product(1, "Laptop Pro", 2000)` and assert `size() == 1`; it fails (unless the two hashes happen to collide).
- A second bug: `name` and `price` have setters and are part of `hashCode`; changing the price after the object is in the set leaves it in the wrong bucket, and `contains` returns `false`.
- Fix: `hashCode()` returns `Integer.hashCode(id)`, as in practice 4's solution below. Don't use a record here: a record compares every field.
::::

### Exercise 2: Choose among three AI collection proposals

Three needs, and the AI proposed one collection for each. Accept or reject each proposal, with a reason.

1. A blocklist of 2 million emails, checked on every sign-up request (300 requests/second). AI: a `List<String>` loaded from the database at startup.
2. "Recently viewed products": at most 20, no duplicates, most recent first. AI: a `TreeSet<Product>` sorted by view time.
3. Grouping 100,000 orders by customer to send digest emails. AI: a `HashMap<Long, List<Order>>` with `computeIfAbsent`.

::::deep[Solution to Exercise 2]
1. **Reject.** `contains` on a 2-million-element `List` is O(n): 300 × 2·10⁶ = 6·10⁸ operations per second, several cores on its own. Use a `HashSet<String>` (lowercase on insert and on lookup). If several instances update the blocklist at runtime: a Redis set or an indexed table.
2. **Reject.** A `TreeSet` decides duplicates with `compare`: the same product with a different view time is a different element, so duplicates come back. Changing the time of an element already in the tree also corrupts the tree. Use a `LinkedHashSet<Product>` (equals by id): `recent.addFirst(p)` (Java 21, relocates it to the front if present), then `if (recent.size() > 20) recent.removeLast()`.
3. **Accept.** `byCustomer.computeIfAbsent(order.customerId(), k -> new ArrayList<>()).add(order)` is O(n). Or `Collectors.groupingBy(Order::customerId)`. What would change it: if the data is already in a database, `GROUP BY` or sort by customer and process one group at a time, so 100,000 orders don't sit in memory.
::::

### Exercise 3: Read an incident

The AI refactored `PriceService`, described as "only modernised syntax, no behaviour change": `collect(Collectors.toList())` became `.toList()`. CI is green. Two days later, exactly the orders with a promo code return 500; the log says `java.lang.UnsupportedOperationException at java.util.ImmutableCollections.uoe`, called from `PromoApplier.addGift`. Diagnose it, say what you do in the first 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 3]
- Diagnosis: `.toList()` (Java 16+) returns an unmodifiable list; `Collectors.toList()` returns an `ArrayList` in practice. `PromoApplier.addGift` calls `items.add(gift)` on that list. No test goes through the promo branch, so CI stayed green.
- First 15 minutes: revert the refactor commit, or change just that spot back to `collect(Collectors.toCollection(ArrayList::new))`.
- Root fix: decide who owns the list. The service returns an unmodifiable list (safer), and `PromoApplier` makes its own copy with `new ArrayList<>(items)` before adding. Add a test for the promo branch, and tell the AI that switching `Collectors.toList()` to `toList()` **is a behaviour change**.
::::

::::deep[Practice 1: Manage a list of numbers with ArrayList, with solution]
Task: a program that lets the user add, update, delete and view a collection of numbers.

**Solution to Exercise 1**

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
::::

::::deep[Practice 2: Count word frequency with HashMap, with solution]
Task: read a paragraph, count how many times each word appears and print the result.

**Solution to Exercise 2**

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

- Normalize case; split on anything that **isn't** a letter or digit (`\p{L}` also matches accented letters).
- Use `merge` instead of a `containsKey` + `put` pair.
- If you only need counts and not ordering, `HashMap` is faster. With streams: `Collectors.groupingBy(w -> w, Collectors.counting())`. Collectors, `toMap` with duplicate keys and other stream traps are in the [lambdas and Stream API post](/en/posts/lambda-va-stream-api).
::::

::::deep[Practice 3: Count distinct values with HashSet, with solution]
Task: count how many different values a sequence contains, e.g. `1, 2, 2, 3, 4, 5, 4` has 5 distinct numbers.

**Solution to Exercise 3**

```java
static int countDistinct(int[] nums) {
    Set<Integer> seen = new HashSet<>();
    for (int n : nums) seen.add(n);   // duplicate adds are ignored
    return seen.size();
}
// or: Arrays.stream(nums).distinct().count()
```

O(n) time, O(n) extra memory. If extra memory isn't allowed, sort and count how often the value changes: O(n log n).
::::

::::deep[Practice 4: `ArrayList<Student>` by index and `HashSet<Product>` by ID, with solution]
Task, two small exercises:

- (a) A `Student(name, age)` record printed as `Name: <name>, Age: <age>`. Add three students to an `ArrayList` and print; insert one at **index 1** and print; remove the student at **index 0** and print.
- (b) A `Product(id, name, price)` class with getters/setters and overridden `toString`, `equals` and `hashCode`. Add five products to a `HashSet`, one of them with a **duplicate ID** but a different name/price and one a full duplicate; print the set; then remove the product with ID 3.

**Solution to Exercise 4**

```java
import java.util.*;

public class StudentProduct {

    record Student(String name, int age) {
        @Override
        public String toString() { return "Name: " + name + ", Age: " + age; }
    }

    // The business identity is the ID: two Products with the same ID are "the same product"
    static final class Product {
        private final int id;
        private String name;
        private double price;

        Product(int id, String name, double price) {
            this.id = id;
            this.name = name;
            this.price = price;
        }

        int getId() { return id; }
        String getName() { return name; }
        double getPrice() { return price; }
        void setName(String name) { this.name = name; }       // not part of equals/hashCode
        void setPrice(double price) { this.price = price; }   // so changing it can't break the HashSet

        @Override
        public boolean equals(Object o) {
            return this == o || (o instanceof Product p && p.id == id);
        }

        @Override
        public int hashCode() { return Integer.hashCode(id); }

        @Override
        public String toString() { return "Product{id=" + id + ", name=" + name + ", price=" + price + "}"; }
    }

    static void print(String title, List<Student> students) {
        System.out.println(title);
        students.forEach(s -> System.out.println("  " + s));
    }

    public static void main(String[] args) {
        List<Student> students = new ArrayList<>();
        students.add(new Student("Alice", 20));
        students.add(new Student("Bob", 22));
        students.add(new Student("Charlie", 21));
        print("Initial:", students);

        students.add(1, new Student("David", 23));   // insert: shifts Bob and Charlie right
        print("After add at index 1:", students);    // Alice, David, Bob, Charlie

        students.remove(0);                          // remove(int): by position
        print("After remove index 0:", students);    // David, Bob, Charlie

        Set<Product> products = new HashSet<>();
        products.add(new Product(1, "Laptop", 1500.0));       // true
        products.add(new Product(2, "Mouse", 20.0));          // true
        products.add(new Product(3, "Keyboard", 45.0));       // true
        products.add(new Product(1, "Laptop Pro", 2000.0));   // false: same ID
        products.add(new Product(1, "Laptop", 1500.0));       // false: full duplicate
        products.forEach(System.out::println);                // 3 products, the first "Laptop" is kept

        products.removeIf(p -> p.getId() == 3);      // or products.remove(new Product(3, "", 0))
        System.out.println("After removing id 3: " + products.size() + " products");   // 2
    }
}
```

Notes:

- `add(1, x)` and `remove(0)` on an `ArrayList` both shift everything after them, O(n). With three elements you won't notice, but removing from the front of a big list inside a loop is O(n²); use an `ArrayDeque` or iterate backwards instead.
- "Duplicate" is a **business** decision: here two products with the same ID are one product, so `equals`/`hashCode` use only `id`. If `Product` were a record `Product(id, name, price)`, the record would compare **every field** and `"Laptop Pro"` with ID 1 would be added as a separate product. Neither is right in general; choose on purpose.
- A duplicate `add` **doesn't overwrite**: the set keeps the old object (`"Laptop"`, 1500.0). If you want "update if present", use a `Map<Integer, Product>` and `put`.
- The field used by `hashCode` (`id`) is `final`; `name` and `price` can change because they don't affect the bucket. Letting `id` change after the object is in a set is a reliable way to "lose" elements.

I ran the program on JDK 21 and the output matches the comments above.
::::

## Remember

- [ ] Pick `List`, `Set`, `Map` or `Queue` by the most frequent operation, using the table in section 3; declare variables with the interface.
- [ ] The four steps of `HashSet.add`: `hashCode` picks the bucket, `equals` decides duplicates; both methods use the same fields.
- [ ] Removing while iterating: `removeIf` or `iterator.remove()`; `remove(1)` on a `List<Integer>` removes by index.
- [ ] `removeAll(big ArrayList)` (and `retainAll`) is O(n·m): wrap the argument in a `HashSet`.
- [ ] `List.of`, `Map.of`, `toList()` are unmodifiable and reject `null`; to modify, use `new ArrayList<>(...)`.
- [ ] Use `getOrDefault`, `putIfAbsent`, `computeIfAbsent`, `merge`; a function returning `null` removes the entry.
- [ ] Ask the AI for the most frequent operation and the real `n` before accepting the collection it picked.

References (checked November 2026): [JEP 431: Sequenced Collections](https://openjdk.org/jeps/431), [`List` (Java SE 25): Unmodifiable Lists](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/List.html), [`Map` (Java SE 25): Unmodifiable Maps](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Map.html), [`Stream.toList()` (Java SE 25)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/Stream.html).

## Useful phrases for interviews

- "The **contract between** equals and hashCode is what makes hash-based collections work."
- "I **declare the variable as the interface**, `List` or `Map`, so swapping the implementation is a one-line change."
- "`hashCode` **decides which bucket to look in**; `equals` decides whether it's actually a duplicate."
- "Whether two products count as duplicates is **a business decision**, so I choose the fields in equals on purpose."
- "`getOrDefault` **never writes to the map**; if I want the default stored, I use `computeIfAbsent`."
- "For counting, `merge` with `Integer::sum` **replaces the get-check-put dance** with a single call."
- "Removing inside a for-each **trips the fail-fast check**, so I use `removeIf` or the iterator's own `remove`."
- "`retainAll` **keeps only what's in both**, but I wrap the argument in a HashSet so it isn't O(n times m)."
- "If insertion order matters for the output, I **switch to the Linked variant**, LinkedHashMap or LinkedHashSet."

