---
title: "Linear data structures: arrays, linked lists, stacks and queues"
description: "Why the same loop runs in 3 ms or 5 seconds: what each array, linked list, stack and queue operation costs on real code paths, how to choose, and how to review AI-written code that picks the wrong structure."
date: 2026-11-17
area: dsa
level: junior
kind: concept
series: backend-fundamentals
tags: [array, linked-list, stack, queue, cache-locality]
coverIcon: "lucide:binary"
---

> **Data structures** series: **1. Arrays, linked lists, stacks, queues** · [2. List, Set, Map](/en/posts/java-collections-list-set-map) · [3. TreeMap, Comparator, iterators](/en/posts/treemap-comparator-va-iterator) · [4. Inside ArrayList and HashMap](/en/posts/java-collections-ben-trong-jdk)

:::summary
```mermaid
flowchart LR
  Q{"Most frequent operation"} -->|"read by index, iterate"| A["ArrayList"]
  Q -->|"add, take at one or both ends"| D["ArrayDeque"]
  Q -->|"insert, remove at a node you hold"| L["linked list (rare)"]
```

- An operation's cost depends on how data sits in memory: adjacent cells or scattered nodes linked by pointers.
- An array reads element `i` in O(1); inserting or removing at the front or middle is O(n) because elements shift.
- A linked list inserts and removes in O(1) **once you hold the node**, but reaching it is O(n) and cache-unfriendly.
- Stacks (LIFO) and queues (FIFO) only touch one or two ends, so every operation is O(1).
- In Java: default to `ArrayList`, use `ArrayDeque` for stacks and queues; `get(i)` on a `LinkedList` inside a loop is O(n²).

**Read on if:** your code has a hand-rolled queue or a `LinkedList`, or you are about to review AI-written code that picked a structure "because insert is O(1)".
:::

::::sheet
### Array: adjacent cells
An array is a sequence of same-typed elements in **adjacent** memory cells, so cell `i` is at `base + i * size`. Reading by index is O(1).

| | Static array | Dynamic array |
| --- | --- | --- |
| Size | Fixed once created | Grows when full |
| Java | `int[]`, `String[]` | `ArrayList<E>` |
| When full | Can't change | Allocate bigger, copy over |

### Linked list: chained nodes
Each element is a separate **node** holding data and a `next` reference. Insert/delete is O(1) **once you have the node**, but finding it is O(n).

```mermaid
flowchart LR
  H(["head"]) --> A["10"]
  A --> B["20"]
  B --> C["30"]
```

### Array or linked list
Big-O says linked lists insert cheaply, but the CPU reads in 64-byte **cache lines**. Adjacent arrays get prefetched; linked lists chase pointers and miss the cache.

| | ArrayList | LinkedList |
| --- | --- | --- |
| Read by index | O(1) | O(n) |
| Insert/delete at front | O(n) | O(1) |
| Memory per element | 4 bytes | ~24 bytes |

### Doubly lists and sentinels
A **sentinel** is a dummy node that always exists at each end, so every real node has non-`null` `prev` and `next`. Inserting sets all four pointers.

```java
Node pred = succ.prev;
node.prev = pred;
node.next = succ;
pred.next = node;
succ.prev = node; // often forgotten
```

### Stacks and queues
A **stack** is LIFO, you only touch the top, like a pile of plates. A **queue** is FIFO, add at the rear, remove from the front, like a ticket line. All O(1).

- Stack: call stack, undo, bracket checking, DFS
- Queue: BFS, job queues, thread pools
- Java: use `ArrayDeque` for both
- `offer/poll/peek` return `false`/`null` instead of throwing

### Remember
- Default to `ArrayList`; for a stack or queue, `ArrayDeque`.
- A Java array is always an object on the heap.
- Removing the last node of a singly list is O(n), even with `tail`.
- Stacks and queues have no random access.
### Interview points
- Why is array access O(1), linked list O(n)? → Array computes the address, list must walk.
- Queue from two stacks? → Pour `in` into `out` when empty, amortized O(1).
- How can cache locality beat Big-O? → A cache miss ~100 ns, an L1 read ~1 ns.
### Common mistakes
- Trusting Big-O and picking `LinkedList`: `ArrayList` is usually faster, even mid-list.
- Inserting into a doubly list without `succ.prev = node`; backward walks break.
- Thinking a static Java array lives on the stack, as in C.
::::

## 1. The real problem

A batch job walks 100,000 orders with `for (int i = 0; i < orders.size(); i++) orders.get(i)` in a few milliseconds. Someone swaps `ArrayList` for `LinkedList` "for faster inserts" and the job takes **about 5 seconds**. A job queue built on `ArrayList.remove(0)` is the same story: draining 100,000 jobs takes ~370 ms, `ArrayDeque.poll()` under 2 ms.

## 2. Why the same line of code costs so differently

**Key idea:** an operation's cost is how many memory cells it touches times the price of each touch; the memory layout decides both.

An array puts elements in **adjacent** cells: cell `i` sits at `base + i * size`, reachable directly, and the CPU pulls in a whole 64-byte cache line at once. A linked list scatters nodes across the heap: reaching element `i` means walking `i` nodes, and every step can be a cache miss (~100 ns, versus ~1 ns for an L1 read).

```mermaid
flowchart LR
  subgraph AR["Array: adjacent cells, address by arithmetic"]
    a0["0"] --- a1["1"] --- a2["2"] --- a3["3"]
  end
  subgraph LL["Linked list: scattered nodes, walk step by step"]
    n0["0"] -->|next| n1["1"] -->|next| n2["2"] -->|next| n3["3"]
  end
```

| Operation | Dynamic array | Linked list | Stack, queue |
| --- | --- | --- | --- |
| Read element `i` | O(1) | O(n) | not available |
| Add, remove at the end | O(1) amortized | O(1) with `tail`; removing a singly list's tail O(n) | O(1) |
| Add, remove at the front | O(n), shifts everything | O(1) | O(1) |
| Insert in the middle | O(n), shifts the rest | O(1) once you hold the node, finding it O(n) | not available |
| Full scan | sequential read, very fast | pointer chasing, many times slower | pop until empty |

Not just Java: `list.pop(0)` in Python shifts the whole list, which is why the Python docs recommend `collections.deque`; Go slices, C#'s `List<T>` and JavaScript arrays are dynamic arrays too.

## 3. Mental model

**Key idea:** list the operations on the hot path and pick the structure that makes the most frequent one cheap; when Big-O ties, the array wins thanks to the cache.

Ask in order: do you need position `i`? Then a dynamic array. Only adding and taking at one or both ends? Then a stack or a queue. Already holding a node and constantly moving it elsewhere (an LRU cache)? Then a doubly linked list plus a `HashMap`.

| Structure | Use when | Don't use when |
| --- | --- | --- |
| `int[]`, `String[]` | size known up front, many numbers stored compactly | you need to add or remove elements |
| `ArrayList` | the default: index reads, appends, iteration | constant adds and removes at the front |
| `ArrayDeque` | stacks, queues, adding and taking at both ends | you need `get(i)`; several threads share it |
| `ArrayBlockingQueue`, `LinkedBlockingQueue` | bounded multi-threaded producer/consumer | a single thread, no waiting needed |
| `LinkedList` | rare: in-place insert, remove via a `ListIterator` | almost everything else |
| Hand-written doubly list + `HashMap` | a custom LRU cache, moving a node to the front in O(1) | `LinkedHashMap` is enough |

## 4. In Java

**Key idea:** default to `ArrayList`; use `ArrayDeque` for stacks and queues; iterate a `List` with for-each or an `Iterator`, never with `get(i)`.

```java
List<Order> orders = new ArrayList<>();      // the default
for (Order o : orders) process(o);           // for-each: O(n) for any List

Deque<String> stack = new ArrayDeque<>();    // LIFO
stack.push("a");
stack.push("b");
stack.pop();                                 // "b"

Queue<Job> jobs = new ArrayDeque<>();        // FIFO
jobs.offer(job);                             // add at the rear
Job next = jobs.poll();                      // take the front, null if empty

// Avoid on the hot path:
// for (int i = 0; i < linked.size(); i++) linked.get(i);  // O(n²)
// arrayList.remove(0);                                     // O(n) each time
```

Other languages: Go uses slices and `container/list`; C# has `List<T>`, `LinkedList<T>`, `Stack<T>`, `Queue<T>`; Python has `list` and `collections.deque`. New to Big-O? Read [the Big-O post](/en/posts/thuat-toan-co-ban) first; [part 4](/en/posts/java-collections-ben-trong-jdk) opens the JDK to show how `ArrayList`, `ArrayDeque` and `HashMap` work.

::::deep[Arrays: static, dynamic, and why Java arrays live on the heap]
**Key idea:** a sequence of elements of the **same type**, **in order**, in **adjacent memory cells**, so index access is O(1).

The address of element `i` is just `base + i * elementSize`. Need 10 numbers? Use one array, not ten variables `a0`, `a1`, ...

```java
int[] scores = new int[10];          // 10 elements, all default to 0
for (int i = 0; i < scores.length; i++) {
    scores[i] = i * 10;
}
int sum = 0;
for (int s : scores) sum += s;
```

**Static vs dynamic arrays**

| | Static array | Dynamic array |
| --- | --- | --- |
| Size | Fixed once created | Grows automatically when full |
| Java example | `int[]`, `String[]` | `ArrayList<E>` |
| How it works | One contiguous block | Wraps a static array; when full, allocates a bigger one and copies over |

A Java array is always an object on the **heap**, created at runtime with `new`; unlike a local array in C/C++.

**Where Java arrays live in memory**

:::pitfall[Java arrays always live on the heap, not the stack]{level=junior}
You often hear that a static array is "allocated at compile time" and "lives on the stack". That's true for local arrays in C/C++, but **not in Java**.

- Every Java array is an object, created at runtime with `new`, and it lives on the **heap**. Only the reference variable `scores` sits on the stack.
- The length can be a variable (`new int[n]`); it just can't change after creation.
- The JIT may optimize small arrays away through escape analysis, but that's a JVM detail, not language semantics.
- The correct syntax is `int[] nums = new int[10];`, not `int nums = new int[10]`.
:::
::::

::::deep[Linked lists: singly, doubly and circular variants]
**Key idea:** each element is a separate **node** linked by references; insert/delete is just rewiring, the price is losing index access.

It avoids two weak spots of arrays: needing one big contiguous block, and **shifting** everything after a middle insert or delete. A node holds `data` and `next`; the list keeps a `head`, usually a `tail` and a `size`.

```mermaid
flowchart LR
  H([head]) --> A
  A["data: 10 | next"] --> B["data: 20 | next"]
  B --> C["data: 30 | next"]
  C --> N((null))
  T([tail]) --> C
```

**Singly vs doubly linked lists**

| Kind | Each node points to | Trade-off |
| --- | --- | --- |
| **Singly** | Only the **next** node | Forward walks only |
| **Doubly** | The **previous** (`prev`) and **next** node | Walk both ways, unlink a known node in O(1), one extra reference per node |

`java.util.LinkedList` is a **doubly linked list**.

**Circular variants: circular and circular doubly linked lists**

- **Circular linked list**: the last node points back to the first. Handy for round-robin scheduling.
- **Circular doubly linked list**: combines both. The last node's `next` points to the first node and the first node's `prev` points to the last, so you can loop around in either direction and reach every node from any node.
- It fits playlists (next/previous track, wrapping around at the end), round-robin scheduling, and an LRU cache built around a **single** sentinel: `sentinel.next` is the most recently used entry, `sentinel.prev` the one to evict.
::::

::::deep[Linked lists: get, insert, delete, and why removing a singly list's tail is still O(n)]
**Basic operations**

| Operation | How | Cost |
| --- | --- | --- |
| **get(index)** | Walk from `head` one node at a time | O(n) |
| **insert(index, value)** | Find the node before (O(n)), rewire two references (O(1)) | Head O(1); tail O(1) with a `tail` pointer |
| **delete(index)** | Make the node before "skip over" the removed one | Head O(1); tail of a *singly* list still O(n), even with `tail` |

```mermaid
flowchart LR
  subgraph "Insert X between A and B"
    A1[A] -. "old next" .-> B1[B]
    A1 -- "1. A.next = X" --> X1[X]
    X1 -- "2. X.next = B" --> B1
  end
```

Grab `A.next` (that is, B) **before** you overwrite it, or you lose the rest of the list.

**Why removing the tail of a singly list is still O(n)**

You need the second-to-last node to fix its `next`, and a singly list can't walk backward from `tail`.
::::

::::deep[Array or linked list: the full comparison and cache locality]
**Array vs linked list**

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

Thanks to the CPU cache, `ArrayList` is usually **faster** than `LinkedList`, even for middle inserts. Default to `ArrayList`; for a queue or stack use `ArrayDeque`.

**Cache locality: why ArrayList wins despite the same Big-O**

:::til[Cache locality makes ArrayList usually faster than LinkedList, even for middle inserts]{level=mid}
The CPU doesn't read RAM byte by byte; it pulls in whole **cache lines** (usually 64 bytes).

- Scanning an `int[]`: one fetch brings in 16 elements, and the hardware prefetcher can predict the next address.
- Walking a linked list: every step chases a pointer to some other place (pointer chasing), which tends to miss the cache. One trip to main memory costs roughly 100 ns, hundreds of times more than an addition.
- So even for middle inserts at moderate sizes, `ArrayList` is often **still faster** than `LinkedList`: `System.arraycopy` shifts one contiguous block very quickly, while `LinkedList` spends most of its time just *getting to* the insertion point.

Rule of thumb: default to `ArrayList`. Need a stack or queue? Use `ArrayDeque`. `LinkedList` is rarely the best choice.
:::
::::

::::deep[Sentinel nodes and the full MyDoublyLinkedList code]
**Sentinel nodes and doubly linked list operations**

A **sentinel node** (dummy node) is a fake node that **always exists** and holds no real data. With a sentinel `head` and `tail`, every real node has a non-null `prev` and `next`, so insert and delete share one code path, with no `if (head == null)` branches.

```mermaid
flowchart LR
  H["head (sentinel)"] <--> A["2 (index 0)"]
  A <--> B["3 (index 1)"]
  B <--> T["tail (sentinel)"]
```

| Operation | How |
| --- | --- |
| **get(i)** | If `i < size/2`, walk forward from `head.next`, else backward from `tail.prev`: at most `size/2` steps |
| **insert(i, v)** | `succ` at position `i` (or `tail` when `i == size`), `pred = succ.prev`; set **four** references |
| **delete(i)** | `pred = node.prev`, `succ = node.next`, then `pred.next = succ; succ.prev = pred;`: O(1) once you hold the node |

The classic bug: forgetting `succ.prev = node`, which breaks backward walks.

**Full MyDoublyLinkedList code with two sentinels, a walk-through of each operation and a test run**

Most bugs in a hand-written linked list hide in the **edge cases** (the empty list, inserting at the front, removing the last element). Sentinels are like two bookends on a shelf: every book has a neighbour on both sides. In the diagram the two sentinels hold value 0 (the value doesn't matter, nobody reads it). `get(i)` is still O(n), but twice as fast; `delete` doesn't have to hunt for the previous node like a singly list. The four references on insert: `node.prev`, `node.next`, `pred.next`, `succ.prev`.

Examples on the list `2 ⇄ 3`:

- **get(1)**: one step back from the `tail` sentinel.
- **insert(1, 5)**: `pred` is 2, `succ` is 3, and you get `2 ⇄ 5 ⇄ 3`.
- **delete(1)** (node 3) from `2 ⇄ 3`: node 2 links straight to the `tail` sentinel.

```java
public class MyDoublyLinkedList {
    private static final class Node {
        int val;
        Node prev, next;
        Node(int val) { this.val = val; }
    }

    private final Node head = new Node(0); // sentinel, holds no real data
    private final Node tail = new Node(0); // sentinel
    private int size;

    public MyDoublyLinkedList() {
        head.next = tail;
        tail.prev = head;
    }

    // Walk from whichever end is closer: at most size/2 steps.
    private Node node(int index) {
        if (index < 0 || index >= size) {
            throw new IndexOutOfBoundsException("index " + index + ", size " + size);
        }
        if (index < size / 2) {
            Node cur = head.next;
            for (int i = 0; i < index; i++) cur = cur.next;
            return cur;
        }
        Node cur = tail.prev;
        for (int i = size - 1; i > index; i--) cur = cur.prev;
        return cur;
    }

    public int get(int index) { return node(index).val; }

    // index == size means append. No special case for empty list, head or tail.
    public void insert(int index, int value) {
        if (index < 0 || index > size) {
            throw new IndexOutOfBoundsException("index " + index + ", size " + size);
        }
        Node succ = (index == size) ? tail : node(index);
        Node pred = succ.prev;
        Node n = new Node(value);
        n.prev = pred;
        n.next = succ;
        pred.next = n;
        succ.prev = n;
        size++;
    }

    public int delete(int index) {
        Node n = node(index);
        Node pred = n.prev, succ = n.next;
        pred.next = succ;
        succ.prev = pred;
        n.prev = n.next = null; // drop stale links: helps GC and prevents misuse
        size--;
        return n.val;
    }

    @Override
    public String toString() {
        StringBuilder sb = new StringBuilder("[");
        for (Node cur = head.next; cur != tail; cur = cur.next) {
            if (cur != head.next) sb.append(", ");
            sb.append(cur.val);
        }
        return sb.append(']').toString();
    }
}
```

A quick run: `insert(0, 2); insert(1, 3)` gives `[2, 3]` and `get(1)` returns 3; `insert(1, 5)` gives `[2, 5, 3]`; `delete(2)` returns 3 and leaves `[2, 5]`; deleting everything and then calling `insert(0, 7)` still works, with no "empty list" branch anywhere.
::::

::::deep[The four-reference trap, sentinels vs null, and java.util.LinkedList internals]
:::pitfall[Inserting into a doubly linked list must update all four references]{level=junior}
A singly list insert touches two references. A doubly list insert touches **four**: `node.prev = pred; node.next = succ; pred.next = node; succ.prev = node;`.

- The classic bug: forgetting `succ.prev = node`. A forward walk looks fine, but a backward walk (or a `get` that starts from `tail`) skips the new node, and the next delete corrupts the list.
- The safe order: capture `pred` and `succ` in local variables, set the new node's two references, and only then fix `pred.next` and `succ.prev`.
- Delete is the same story: fix both `pred.next` and `succ.prev`.
- Quick self-check: after every operation, a forward walk and a backward walk must yield the same sequence (reversed).
:::

:::tradeoff[Sentinel nodes vs null checks in every operation]{level=mid}
- **Sentinels**: you pay for one or two permanent nodes (a few dozen bytes per list) and get insert/delete code with a single path: no `if (head == null)`, no `if (node == tail)`. Fewer branches mean fewer bugs and code that's easier to prove correct. A good fit when you build the structure yourself: an LRU cache, LeetCode's "Design Linked List", intrusive lists in an OS kernel.
- **No sentinels (null ends)**: no extra nodes, but every operation must handle the empty list, the first element and the last element separately. `java.util.LinkedList` takes this route: `first`/`last` can be `null`, and `linkFirst`, `linkLast` and `unlink` all branch on it.
- With sentinels, a traversal stops at `cur != tail`, not `cur != null`; forget that and you'll print the sentinel's dummy value.
:::

:::til[java.util.LinkedList has no sentinels, but get(i) also starts from the closer end]{level=mid}
`java.util.LinkedList` keeps `first` and `last`, which may be `null` (no dummy nodes). Its internal `node(int index)` checks `index < (size >> 1)`: if true it walks forward from `first`, otherwise backward from `last`.

So `list.get(size - 1)` is O(1), but a `get` in the middle still costs about n/2 steps. Looping over a `LinkedList` with `for (int i...) list.get(i)` is O(n²); use for-each or an `Iterator`.
:::
::::

::::deep[Stacks: operations, uses and `java.util.Stack`]
**Key idea:** **LIFO** (Last In, First Out), like a pile of plates: you only touch the **top**.

| Operation | Meaning | Complexity |
| --- | --- | --- |
| `push(x)` | Put x on top | O(1) |
| `pop()` | Remove and return the top | O(1) |
| `peek()` | Return the top without removing it | O(1) |
| `isEmpty()` | Is the stack empty? | O(1) |
| `isFull()` | Is it full? (only meaningful for a bounded stack) | O(1) |
| `size()` | Number of elements | O(1) |

Uses: the call stack, undo/redo, bracket matching, infix-to-postfix, DFS, the browser's Back button. There's no "i-th element": to see everything, pop until empty.

```java
Deque<String> stack = new ArrayDeque<>();
stack.push("a");
stack.push("b");
stack.push("c");
while (!stack.isEmpty()) {
    System.out.println(stack.pop());   // c, b, a
}
```

> `java.util.Stack` extends `Vector`, so it *does* have `get(i)`: a design flaw, covered in [part 4 of this series](/en/posts/java-collections-ben-trong-jdk).
::::

::::deep[Queues: operations, the two method families of `Queue`, BFS and DFS]
**Key idea:** **FIFO** (First In, First Out), like a line at a ticket counter: add at the **rear**, remove from the **front**.

| Operation | Meaning | Complexity |
| --- | --- | --- |
| `enqueue(x)` | Add x at the rear | O(1) |
| `dequeue()` | Remove and return the front | O(1) |
| `peek()` | Look at the front without removing it | O(1) |
| `size()` | Number of elements | O(1) |

Uses: BFS, job queues, producer/consumer buffers, message brokers (Kafka, RabbitMQ), thread pools (`ThreadPoolExecutor` uses a `BlockingQueue`). No random access either.

In Java, `Queue` is an **interface**; each operation comes in two flavors:

| | Throws on failure | Returns a special value |
| --- | --- | --- |
| Insert | `add(e)` | `offer(e)` → `false` |
| Remove | `remove()` | `poll()` → `null` |
| Examine | `element()` | `peek()` → `null` |

**Bounded queues, BFS and DFS**

- `offer/poll/peek` vs `add/remove/element`: for bounded queues (e.g. `ArrayBlockingQueue`), `offer` is safer than `add`.
- Kafka and RabbitMQ are "queues" at the system level.
- A queue for BFS and a stack for DFS on graphs and grids, plus the trap of marking visited on dequeue instead of enqueue, are in the [graphs and dynamic programming interview post](/en/posts/do-thi-va-quy-hoach-dong).
::::

::::deep[Step-by-step visualisations]
**Key idea:** step-by-step animations (from Y. Daniel Liang's textbook), worth clicking through while you review.

- ArrayList: <https://liveexample.pearsoncmg.com/dsanimation13ejava/ArrayListeBook.html>
- LinkedList: <https://liveexample.pearsoncmg.com/dsanimation/LinkedListeBook.html>
- Stack: <https://liveexample.pearsoncmg.com/dsanimation/StackeBook.html>
- Queue: <https://liveexample.pearsoncmg.com/dsanimation/QueueeBook.html>
::::

::::deep[Re-measuring the numbers in section 1: program and output]
A rough measurement with `System.nanoTime` on JDK 21 (not JMH), three rounds so the JIT has time to kick in. Absolute numbers depend on the machine; the ratios between lines are what matter.

```java
import java.util.*;
public class Bench {
    public static void main(String[] a) {
        for (int round = 0; round < 3; round++) {
            int n = 100_000;
            List<Integer> al = new ArrayList<>();
            for (int i = 0; i < n; i++) al.add(i);
            long t = System.nanoTime(); long s = 0;
            while (!al.isEmpty()) s += al.remove(0);
            long alq = System.nanoTime() - t;
            Deque<Integer> dq = new ArrayDeque<>();
            for (int i = 0; i < n; i++) dq.offer(i);
            t = System.nanoTime();
            while (!dq.isEmpty()) s += dq.poll();
            long dqq = System.nanoTime() - t;
            List<Integer> ll = new LinkedList<>();
            for (int i = 0; i < n; i++) ll.add(i);
            t = System.nanoTime();
            for (int i = 0; i < ll.size(); i++) s += ll.get(i);
            long llget = System.nanoTime() - t;
            t = System.nanoTime();
            for (int x : ll) s += x;
            long llit = System.nanoTime() - t;
            System.out.printf("ArrayList.remove(0) %d ms | ArrayDeque.poll %.2f ms | LinkedList get(i) loop %d ms | LinkedList for-each %.2f ms (%d)%n",
                alq / 1_000_000, dqq / 1e6, llget / 1_000_000, llit / 1e6, s);
        }
    }
}
```

```text
ArrayList.remove(0) 370 ms | ArrayDeque.poll 1.17 ms | LinkedList get(i) loop 4522 ms | LinkedList for-each 2.08 ms (19999800000)
ArrayList.remove(0) 369 ms | ArrayDeque.poll 0.07 ms | LinkedList get(i) loop 5959 ms | LinkedList for-each 3.54 ms (19999800000)
ArrayList.remove(0) 363 ms | ArrayDeque.poll 0.09 ms | LinkedList get(i) loop 4753 ms | LinkedList for-each 0.23 ms (19999800000)
```

The `get(i)` loop on a `LinkedList` is O(n²): each `get` walks on average n/4 steps (from the closer end), about 2.5 billion steps in total. `ArrayList.remove(0)` shifts the whole remainder every time.
::::

## 5. Working with AI

**Key idea:** AI tends to pick structures by textbook Big-O ("`LinkedList` because insert is O(1)") without asking which operation runs most; that part is yours to check.

**Hand to AI:** write a JMH benchmark with production-sized data, generate edge-case tests (empty, one element, insert at the front, remove the tail) for a hand-written structure, read a profiler and find the method burning CPU.

**Check yourself in AI-written code:**

- [ ] No `get(i)` inside a loop over a `LinkedList`, or over a `List` parameter of unknown implementation.
- [ ] No `ArrayList.remove(0)` or `add(0, x)` used as a queue; use `ArrayDeque`.
- [ ] No `java.util.Stack` or `Vector` in new code.
- [ ] A queue shared by several threads is a `BlockingQueue`, not an `ArrayDeque`.
- [ ] A bounded queue uses `offer` and handles the `false` it returns.
- [ ] A hand-written structure has tests for the empty list, front insert, tail removal, and a backward walk that yields the reversed sequence.
- [ ] Any "faster" claim comes with measurements on realistic data sizes.

**Sample prompt:**

```text
This function processes a list of orders, run with 100,000 to 1 million elements.
1. List every collection operation inside the loop, with its Big-O cost
   for the actual implementation (ArrayList, LinkedList, ArrayDeque...).
2. Point out which operation becomes O(n²) when n is large.
3. Propose a replacement structure, justified by the most frequent operation.
4. Write a JMH benchmark comparing old and new with n = 100,000.
Don't change code until I agree with steps 1 and 2.
```

## 6. Exercises for the AI era

**Key idea:** review AI-written code, choose a design, read a performance incident.

### Exercise 1: Review the `isBalanced` function AI wrote

AI generated a function that checks `()`, `[]`, `{}` brackets, described as "O(n), handles every case, tested with `([]{})` and `(]`". Find the bug, name a test that proves it, then fix it.

```java
static boolean isBalanced(String s) {
    Deque<Character> stack = new ArrayDeque<>();
    for (char c : s.toCharArray()) {
        if (c == '(' || c == '[' || c == '{') stack.push(c);
        else if (c == ')' || c == ']' || c == '}') {
            if (stack.isEmpty() || stack.pop() != matching(c)) return false;
        }
    }
    return true;
}
```

::::deep[Solution to Exercise 1]
The bug: the last line returns `true` without checking whether open brackets are left on the stack. `"(()"` and `"((("` both pass as valid. The two tests AI mentioned can't catch it because both leave the stack empty.

The proving test: `assertFalse(isBalanced("(()"))` is red against the current code. A complete set covers all three kinds of mistake: closing with nothing open `"())"`, wrong kind `"(]"`, left open `"(()"`, plus the empty string, which must be `true`.

The fix: `return stack.isEmpty();`. The full solution, with `matching` and eight strings that were run, is in the "Practice 5" fold below.
::::

### Exercise 2: Choose between two email-queue designs

A request thread pushes email jobs, 4 workers take and send them, at most 10,000 jobs waiting. **(A)** an `ArrayDeque` wrapped in a hand-written class with `synchronized` plus `wait`/`notifyAll`; **(B)** `ArrayBlockingQueue<>(10_000)`, the producer calls `offer(job, 50, MILLISECONDS)`, workers call `take()`. Pick one, explain, then say what changes when the service runs three instances and must not lose jobs on restart.

::::deep[Solution to Exercise 2]
- Pick **(B)**. `ArrayBlockingQueue` is a bounded circular array that already gets synchronization right: `take()` waits when empty, `offer` with a timeout returns `false` when full so the producer can answer 503 or log it. (A) can be correct but is easy to get wrong: forgetting the `while` loop around `wait()`, using `notify` instead of `notifyAll`, or forgetting the 10,000 limit.
- `ArrayDeque` is not thread-safe; sharing it between threads without a lock corrupts data.
- Three instances and no lost jobs: each JVM's in-memory queue is wiped on restart and can't share work between instances. Move to a message queue (Kafka, RabbitMQ) or a jobs table in the database, with workers claiming rows via `SELECT ... FOR UPDATE SKIP LOCKED`.
::::

### Exercise 3: Read an incident

A report-export endpoint has had a p99 of 60 ms for six months. A large customer imports 150,000 rows; p99 jumps to 9 seconds, one CPU core is at 100%, and there are no errors in the logs. The profiler: 94% of the time in `java.util.LinkedList.node(int)`, called from `ReportService.render`. Diagnose it, say what to do in the first 15 minutes, and give the root fix.

::::deep[Solution to Exercise 3]
- Diagnosis: `render` loops with `for (int i...) rows.get(i)` over a `LinkedList`. `node(int)` is the helper `get` uses to reach an element: O(n) per call, O(n²) for the loop. Invisible with a few thousand rows; 150,000 rows is about 5.6 billion steps.
- 15 minutes: cap rows per export or move large exports to a background job so other customers aren't affected.
- Root fix: switch the loop to for-each (O(n) for any `List`) and create the list as an `ArrayList`. Add a benchmark or performance test with 200,000 rows, and a review-checklist item: "no `get(i)` on a `List` of unknown implementation".
::::

::::deep[Practice 1 and 2: stack and queue quizzes, with solutions]
**Stack:** create an empty stack, push 18, 2, 6; pop and print; push 17; pop and print; print peek; print size.

**Queue:** enqueue 11, 2, 16; dequeue and print; enqueue 17; dequeue and print; print peek; print size.

**Solutions**

**Stack:**

- After three pushes: `[18, 2, 6]` (6 on top). Pop → **6**.
- Push 17: `[18, 2, 17]`. Pop → **17**.
- Peek → **2**. Size → **2**.
- Answer: **6, 17, 2, 2**, i.e. option B.

**Queue:**

- After three enqueues: `[11, 2, 16]` (11 at the front). Dequeue → **11**.
- Enqueue 17: `[2, 16, 17]`. Dequeue → **2**.
- Peek → **16**. Size → **2**.
- Answer: **11, 2, 16, 2**, i.e. option C.

I re-ran both with `ArrayDeque` to double-check.
::::

::::deep[Practice 3: reversing a string with a stack, solution and the emoji trap]
Write `reverse(String s)` that reverses a string using a stack. This is LIFO practice; in real code just use `new StringBuilder(s).reverse()`.

**Solution**

```java
static String reverse(String s) {
    Deque<Character> stack = new ArrayDeque<>();
    for (char c : s.toCharArray()) stack.push(c);
    StringBuilder sb = new StringBuilder(s.length());
    while (!stack.isEmpty()) sb.append(stack.pop());
    return sb.toString();
}
```

:::pitfall[Reversing a string `char` by `char` breaks emoji (surrogate pairs)]{level=mid}
Reversing a string `char` by `char` (e.g. pushing each `char` onto a stack and popping them) breaks characters outside the BMP such as emoji (surrogate pairs), whereas `StringBuilder.reverse()` handles them correctly.
:::
::::

::::deep[Practice 4: printing numbers in input order with a queue, solution]
Read `n`, then `n` integers, and use a queue to print them back in the order they were entered.

**Solution**

```java
Scanner in = new Scanner(System.in);
int n = in.nextInt();
Queue<Integer> queue = new ArrayDeque<>();
for (int i = 0; i < n; i++) queue.offer(in.nextInt());
while (!queue.isEmpty()) System.out.print(queue.poll() + " ");
```

FIFO, so the output order matches the input order.
::::

::::deep[Practice 5: checking balanced brackets, full solution]
Task: given a string with `()`, `[]`, `{}` mixed with other characters, check that every bracket is closed by the right kind, in the right order. For example `"([]{})"` is balanced; `"(]"`, `"(()"`, `"())"` and `"}{"` are not. It's the classic stack interview question.

**Solution**

The idea: push every opening bracket; a closing bracket must match the **most recent bracket that's still open**, which is exactly the top of the stack (LIFO).

```java
static boolean isBalanced(String s) {
    Deque<Character> stack = new ArrayDeque<>();
    for (int i = 0; i < s.length(); i++) {
        char c = s.charAt(i);
        switch (c) {
            case '(', '[', '{' -> stack.push(c);
            case ')', ']', '}' -> {
                if (stack.isEmpty()) return false;            // closing with nothing open: "())"
                if (stack.pop() != matching(c)) return false; // wrong kind: "(]"
            }
            default -> { }                                     // ignore other characters
        }
    }
    return stack.isEmpty();                                    // something left open: "(()"
}

private static char matching(char close) {
    return switch (close) {
        case ')' -> '(';
        case ']' -> '[';
        default -> '{';
    };
}
// "" -> true, "([]{})" -> true, "if (a[i] == b) { x(); }" -> true
// "(]" -> false, "(()" -> false, "())" -> false, "}{" -> false
```

- O(n) time and, in the worst case (all opening brackets), O(n) memory.
- The three `false` branches catch three different kinds of mistakes, so in an interview, say out loud which branch catches what.
- With only **one** kind of bracket you don't need a stack at all: a `depth` counter is enough (increment on `(`, decrement on `)`, fail if it goes negative).

I ran the solution against the 8 strings above.
::::


## Remember

- [ ] Reading the `i`-th element is O(1) for an array (address math) and O(n) for a linked list (traversal).
- [ ] Linked list insert/delete is O(1) only once you hold the node; removing a singly list's tail is still O(n).
- [ ] Thanks to cache locality, `ArrayList` usually beats `LinkedList` despite the same Big-O.
- [ ] Java: default to `ArrayList`, use `ArrayDeque` for stacks (LIFO) and queues (FIFO); arrays always live on the heap.
- [ ] Review AI-written code with the checklist in section 5: look for `get(i)` in loops and `remove(0)` used as a queue, and ask for measurements on realistic data.

References (checked November 2026): [`ArrayDeque` Javadoc (JDK 25)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/ArrayDeque.html), [`LinkedList` Javadoc](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/LinkedList.html), [`Stack` Javadoc](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Stack.html), [Python tutorial: using lists as queues](https://docs.python.org/3/tutorial/datastructures.html#using-lists-as-queues).

## Useful phrases for interviews

- "The main trade-off here is **random access versus cheap insertion**: arrays give you O(1) reads, linked lists give you O(1) inserts once you have the node."
- "On paper both are O(n), but **in practice** the array wins because of cache locality."
- "I'd **default to** ArrayList and only switch if profiling shows a real problem."
- "A singly linked list can only **walk forward**, so deleting the tail is still linear even if I keep a tail pointer."
- "A closing bracket has to match **the most recent one that's still open**, and that's exactly what a stack gives me."
- "Each element is **moved between the two stacks at most once**, so the queue is amortized O(1)."
- "The array's strength is that the address of element i is **just arithmetic**: base plus i times the element size."
- "Stacks and queues **trade random access for a narrow interface**: you only touch the ends."
- "I'd put **sentinel nodes at both ends**, so every real node has neighbours and insert and delete need no null checks."
