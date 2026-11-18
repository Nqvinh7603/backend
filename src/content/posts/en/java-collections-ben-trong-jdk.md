---
title: "Inside Java Collections: ArrayList, LinkedList, ArrayDeque and HashMap"
description: "How ArrayList grows, why LinkedList and Stack are rarely the right choice, how HashMap hashes, treeifies and resizes, Java 21 Sequenced Collections, a Big-O cheat sheet, and building ArrayList and LinkedList yourself."
date: 2026-11-17
area: dsa
level: senior
kind: concept
series: backend-fundamentals
tags: [arraylist, hashmap, arraydeque, amortized-analysis, load-factor, sequenced-collections]
---

> **Data structures** series: [1. Arrays, linked lists, stacks, queues](/en/posts/cau-truc-du-lieu) · [2. List, Set, Map](/en/posts/java-collections-list-set-map) · [3. TreeMap, Comparator, iterators](/en/posts/treemap-comparator-va-iterator) · **4. Inside ArrayList and HashMap**

Everyone knows how to use `ArrayList` and `HashMap`. Senior interviews keep going: what does `add` cost when the array is full, why does `LinkedList` usually lose to `ArrayList` even for inserts in the middle, what does `HashMap` do when two keys land in the same bucket, why is `Stack` considered a legacy class. Part 4 opens up the JDK to answer those questions, and adds a Big-O cheat sheet plus two exercises where you build `ArrayList` and `LinkedList` yourself.

Read [part 1](/en/posts/cau-truc-du-lieu) (arrays, linked lists, stacks and queues as concepts), [part 2](/en/posts/java-collections-list-set-map) (the List, Set and Map APIs) and [part 3](/en/posts/treemap-comparator-va-iterator) (TreeMap, Comparator, iterators) first.

## 1. Inside the JDK (what senior interviews ask about)

### 1.1. How ArrayList grows

- `new ArrayList<>()` does **not** allocate 10 slots right away. It points at a shared empty array; the first `add` creates the real array with **capacity 10**. (The slides' "default is 10" is right about the number, but the allocation is lazy.)
- When it's full, the new capacity is about **1.5×** the old one: `old + (old >> 1)`. Then `Arrays.copyOf` moves the elements over.
- Since capacity grows geometrically, the total copying cost over n appends is still O(n), so appending is **O(1) amortized**. A single `add` can still cost O(n) when it triggers a resize; in latency-sensitive code that's a visible spike.
- If you know the size up front, say so: `new ArrayList<>(expectedSize)` or `ensureCapacity(n)` avoids repeated resizing.
- `trimToSize()` shrinks the backing array to exactly `size` to save memory.
- `remove(index)` shifts with `System.arraycopy` and then sets the last slot to `null` so the GC can reclaim the object. Forgetting that `null` is a textbook **memory leak** when you write your own data structure.
- `ArrayList` tracks a `modCount`; its iterators check it to detect modification during iteration and throw `ConcurrentModificationException`. That's a **fail-fast** bug detector, not a synchronization mechanism, so don't rely on it for thread safety.
- `ArrayList` is **not thread-safe**. For concurrent use, consider `Collections.synchronizedList`, `CopyOnWriteArrayList` (many reads, very few writes), or redesign so the list isn't shared.

### 1.2. LinkedList in the JDK

- It's a **doubly linked list** that implements both `List` and `Deque`.
- `get(i)` starts from whichever end is closer: from `first` if `i < size/2`, otherwise from `last`. Still O(n).
- Every element is a `Node` object (item, next, prev): about 24 bytes per node with compressed oops, not counting the element itself. `ArrayList` spends just a 4-byte reference per element. More small objects also means more work for the GC.
- Its one real strength: inserting or removing **through a `ListIterator`** at the current position is O(1). For queues and stacks, `ArrayDeque` is better.

### 1.3. Don't use `Stack`, use `ArrayDeque`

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

### 1.4. How HashMap works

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

### 1.5. Java 21: Sequenced Collections

:::til[Java 21 Sequenced Collections: `getFirst()`, `getLast()`, `reversed()`]{level=mid}
Java 21 (JEP 431) added the `SequencedCollection` interface with `getFirst()`, `getLast()`, `addFirst()`, `addLast()`, `removeFirst()`, `removeLast()` and `reversed()`. `List`, `Deque` and `LinkedHashSet` all get them, so on Java 21 you can write `list.getLast()` instead of `list.get(list.size() - 1)`. Fun fact: the course's build-your-own ArrayList/LinkedList homework asks you to write exactly these methods yourself.
:::

### 1.6. Big-O cheat sheet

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

### Exercise 1: Build your own ArrayList and add more methods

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

    @Override
    public String toString() {             // slide 1.3 "show()": [a, b, c]
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < size; i++) {
            if (i > 0) sb.append(", ");     // comma only BETWEEN elements
            sb.append(data[i]);
        }
        return sb.append(']').toString();
    }
}
```

Quick notes:

- `System.arraycopy` handles overlapping source and destination correctly, so it's the right tool both for shifting right (insert) and shifting left (remove), instead of a hand-written loop.
- `getFirst` on an empty list throws `NoSuchElementException`, matching `ArrayList.getFirst()` in Java 21.
- `Objects.equals` makes `indexOf(null)` work.
- `toString()` replaces the slides' `show()` (printing `[a, b, c]`): it puts a comma **before** every element except the first, so there's no trailing comma. Overriding `toString` beats a method that prints straight to `System.out`, because the string is usable in logs, tests and the debugger. An empty list prints `[]`.

:::tradeoff[Growth factor: the slides' `size*2+1` vs the JDK's 1.5x]{level=mid}
The slides' `ensureCapacity` grows the array to `size * 2 + 1`, while the JDK uses `old + (old >> 1)` (about 1.5x); the solution above follows the JDK. Both grow **geometrically**, so appending stays O(1) amortized; only the constant changes.
- **Bigger factor (2x)**: fewer copies, but the array can be almost half empty, so it wastes more memory. The `+1` keeps a capacity of 0 from staying stuck at 0.
- **Smaller factor (1.5x)**: at most about a third wasted, at the cost of copying more often. With a factor below 2, previously freed blocks can eventually add up to enough room for the new array, which lets the allocator reuse memory.
- The real mistake is growing by a **constant amount** (say `+10` each time): then n appends cost O(n²) in copying.
:::

### Exercise 2: Build your own LinkedList and add more methods

Task: starting from the lesson's singly linked list (with `head`, `tail`, `size`), add `clear`, `contains`, `indexOf`, `lastIndexOf`, `set`, `getFirst`, `getLast`.

:::pitfall[Common bugs in a hand-written singly linked list]{level=junior}
The slides' singly linked list (with `head`, `tail`, `size`) has a few mistakes worth learning from:
- `addLast` calls `get(size - 1)` to find the last node (O(n)) even though `tail` is right there (O(1)).
- `removeLast` on a one-element list calls `get(-1)`, which returns `null`, which leads to a `NullPointerException`.
- `remove(i)` finds `Node(i-1)` and then walks the list again from the start to find `Node(i+1)`, which is simply `node(i-1).next.next`. And if the last node is removed through the "middle" branch, `tail` isn't updated.
- `show()` calls `get(i)` inside a loop, which makes it **O(n²)**. You always traverse a linked list by following `next`.
- The `Node` class has no `Node(e)` constructor, yet the code calls `new Node(e)`.
- Smaller ones still worth knowing: the method name `removeFist` is a typo; `get(n)` with `n` out of range silently returns `null` instead of throwing; `add(i, e)` with `i > size` silently appends instead of failing; `remove(i)` with `i >= size` corrupts the list. The solution below validates the index and throws `IndexOutOfBoundsException` in all of these cases.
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

## Interview questions

### Mid

:::interview[How does ArrayList grow, and why is add O(1) amortized?]{level=mid}
The default constructor starts with an empty array; the first add allocates 10 slots. When full, it allocates a new array about 1.5× bigger and copies over. Because capacity grows geometrically, the total copying across n adds is bounded by a constant times n, so each add averages O(1), even though a single add can be O(n).
:::

:::interview[When is LinkedList actually better than ArrayList?]{level=mid}
Rarely. Mainly when you insert or remove a lot in the middle through a `ListIterator` that's already positioned there, or need cheap head operations and don't want `ArrayDeque`. In most benchmarks ArrayList wins thanks to cache locality and fewer objects; LinkedList carries ~24 bytes of overhead per node and makes the GC work harder.
:::

:::interview[Why use ArrayDeque instead of Stack?]{level=mid}
`Stack` extends `Vector`: every method is synchronized (needless overhead), and it exposes index-based methods that break LIFO. `ArrayDeque` is a circular array with O(1) amortized push/pop, no locking and no node allocation. The Javadoc itself recommends `Deque`.
:::

### Senior

:::interview[Walk me through how HashMap works in Java 8+.]{level=senior}
A power-of-two array of buckets (16 by default). The hash is spread with `h ^ (h >>> 16)` and the index is `hash & (n-1)`. Collisions chain in a list; once a bucket hits 8 nodes and the table has at least 64 slots it becomes a red-black tree (O(log n) worst case), and it turns back into a list at 6. When size exceeds `capacity * 0.75` the table doubles and entries are split. Not thread-safe; allows one null key.
:::

:::interview[What goes wrong if you use a mutable object as a HashMap key?]{level=senior}
If a field that feeds `hashCode` changes after the put, the entry stays in its old bucket while `get` computes a new one, so it's never found. The entry becomes unreachable garbage that still takes memory, i.e. a leak. Use immutable keys (String, records, Long).
:::

:::interview[Which queue would you use for producer/consumer in production, and why bounded?]{level=senior}
`ArrayBlockingQueue` or `LinkedBlockingQueue` **with a capacity**. An unbounded queue hides the fact that consumers are slower than producers until the heap fills up and you hit `OutOfMemoryError`. A bounded queue creates backpressure: producers block or get `false` from `offer`, so you can reject requests, shed load or scale consumers. Note that `Executors.newFixedThreadPool` uses an unbounded `LinkedBlockingQueue`, which is a common trap.
:::

:::interview[How would you build an LRU cache with Java Collections?]{level=senior}
Use `new LinkedHashMap<>(capacity, 0.75f, true)` (access order, so every get moves the entry to the end) and override `removeEldestEntry` to return `size() > capacity`. Get and put are O(1). From scratch, combine a HashMap (key → node) with a doubly linked list. For concurrent access you need locking, or a library like Caffeine.
:::

## Useful phrases for interviews

- "Appending is **amortized** constant time; the occasional resize is O(n), but it's spread across all the cheap appends."
- "Under the hood, HashMap **hashes the key to a bucket** and falls back to a tree when a bucket gets too crowded."
- "I'd **reach for** ArrayDeque here, since Stack is a legacy, synchronized class."
- "In production I'd **make the queue bounded** so we get backpressure instead of running out of memory."
- "That approach **breaks down when** keys are mutable, because the hash changes after insertion."
- "`new ArrayList<>()` **allocates lazily**: the ten-slot array only appears on the first add."
- "Java 8 **treeifies a bucket** once it has eight entries and the table has at least 64 slots, so the worst case drops to O(log n)."
- "If I know the size up front, I **presize the collection** to avoid repeated resizing."

Notes based on the Fundamentals of Backend course (Ronin Engineer) and the Hỏi Dân IT Java Core material, plus my own research, rewritten in my own words.
