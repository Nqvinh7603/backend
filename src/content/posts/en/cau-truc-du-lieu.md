---
title: "Linear data structures: arrays, linked lists, stacks and queues"
description: "Someone swaps ArrayList for LinkedList to get faster inserts, and a loop over 100,000 orders goes from a few milliseconds to more than 4 seconds. Look at how data sits in memory to understand arrays, linked lists, stacks and queues, and pick the one you need."
date: 2026-11-17
area: dsa
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [array, linked-list, stack, queue, cache-locality]
coverIcon: "lucide:binary"
---

> **Data structures** series: **1. Arrays, linked lists, stacks, queues** · [2. List, Set, Map](/en/posts/java-collections-list-set-map) · [3. TreeMap, Comparator, iterators](/en/posts/treemap-comparator-va-iterator) · [4. Inside ArrayList and HashMap](/en/posts/java-collections-ben-trong-jdk)

:::summary
An array keeps its elements side by side, so you can go straight to any position, while a linked list joins separate pieces that you have to follow one by one. In Java, use `ArrayList` for lists and `ArrayDeque` for queues and stacks. In a review, look out for `get(i)` on a `LinkedList` and `remove(0)` on an `ArrayList`.
:::

::::sheet
### Array: elements side by side in memory
An array stores elements of one type in adjacent memory cells. The address of element `i` is simply `base + i * size`, so reading by index is O(1).

| | Static array | Dynamic array |
| --- | --- | --- |
| Size | Fixed once created | Grows when full |
| Java | `int[]`, `String[]` | `ArrayList<E>` |
| When full | Can't change | Allocate bigger, copy over |

### Linked list: nodes joined by references
Each **node** holds data and a `next` reference to the following node. Once you have the node, inserting or deleting is O(1), but getting to it is O(n).

```mermaid
flowchart LR
  H(["head"]) --> A["10"]
  A --> B["20"]
  B --> C["30"]
```

### Comparing ArrayList and LinkedList
The CPU reads memory in 64-byte **cache lines**, so when you walk an array the next element is usually cached already. Linked list nodes are scattered, so cache misses are common.

| | ArrayList | LinkedList |
| --- | --- | --- |
| Read by index | O(1) | O(n) |
| Insert/delete at front | O(n) | O(1) |
| Memory per element | 4 bytes | ~24 bytes |

### Doubly linked lists and sentinel nodes
A **sentinel** is a dummy node that always exists at each end, so `prev` and `next` of a real node are never `null`. An insert must set all four references.

```java
Node pred = succ.prev;
node.prev = pred;
node.next = succ;
pred.next = node;
succ.prev = node; // often forgotten
```

### Stacks (LIFO) and queues (FIFO)
A stack removes the element added last (LIFO). A queue removes the element added first (FIFO). Adding and removing are both O(1).

- Stacks are used for the call stack, undo, bracket checking and DFS.
- Queues are used for BFS, job queues and thread pools.
- In Java, use `ArrayDeque` for both.
- `poll` and `peek` return `null` when empty and don't throw.

### Remember
- Use `ArrayList` for lists, `ArrayDeque` for stacks and queues.
- A Java array is always an object on the heap.
- Removing the last node of a singly linked list is O(n), even with `tail`.
- Stacks and queues can't be read by index.
### Interview points
- Why is array access O(1), linked list O(n)? → An array computes the address, a linked list walks node by node.
- How do you build a queue from two stacks? → When `out` is empty, move all of `in` over, amortized O(1).
- Why is walking an array faster if both are O(n)? → An L1 read takes ~1 ns, a cache miss ~100 ns.
### Common mistakes
- Choosing `LinkedList` for fast inserts, when `ArrayList` is usually faster even in the middle.
- Forgetting `succ.prev = node` in a doubly linked list, which breaks backward walks.
- Thinking a Java array lives on the stack like a local array in C.
::::

An end-of-day job goes through 100,000 orders, calling `orders.get(i)` in a `for` loop. `orders` is an `ArrayList`, and it takes a few milliseconds. Someone hears that `LinkedList` inserts faster and switches. The result is still correct, but just walking the list takes over 4 seconds (measured on JDK 25, other machines will differ).

## How arrays and linked lists store data in memory

**An array computes an address and reads any element directly. A linked list has to walk node by node to get there.**

| | `ArrayList` | `LinkedList` |
| --- | --- | --- |
| Storage | An array: numbered memory slots side by side. When full, it copies to a larger array | Each element lives somewhere else with the address of the next one, together called a node. Linked both ways |
| Getting element 500 | Reads that slot directly | Passes 499 elements, or starts from the other end if closer |
| Cost of `get(i)` | O(1): a longer list is no slower | O(n): twice the length takes twice the time. In a loop of n rounds it becomes O(n²) |

That loop starts again from one end every time: 100,000 calls, 25,000 steps on average, 2.5 billion in total. The [post on Big-O](https://steelreed.com/en/posts/thuat-toan-co-ban/) explains the calculation.

With `for (Order o : orders)`, a `LinkedList` also finishes in a few milliseconds, because the loop remembers its current node. Unless you need the index, write it this way.

## The cost of inserting into a LinkedList and an ArrayList

**A linked list inserts in O(1) only when you already hold the node at the right place. Walking to that node is still O(n).**

| Inserting in the middle | Work to do | Cost |
| --- | --- | --- |
| `LinkedList` | Walk to the node, then change a few addresses | O(n) to walk, O(1) to insert |
| `ArrayList` | Shift every later element by one slot | O(n) |

On real machines, shifting array elements is faster. The CPU reads 64 adjacent bytes at once, so the next slot is usually already there, in about 1 nanosecond. Nodes are scattered, and each step may wait around 100.

So I use `ArrayList` almost all the time. Places that need a `LinkedList` are very rare.

## Using ArrayDeque as a queue and a stack in Java

**To take elements from the front or the back, use `ArrayDeque`. It works as both a queue and a stack.**

```java
Queue<Job> jobs = new ArrayDeque<>();        // queue
jobs.offer(job);                             // add at the back
Job next = jobs.poll();                      // take from the front, null if empty

Deque<String> stack = new ArrayDeque<>();    // stack
stack.push("a");
stack.push("b");
stack.pop();                                 // "b"
```

Taking all 100,000 jobs from the front:

| Approach | Each removal | Total time |
| --- | --- | --- |
| `ArrayList.remove(0)` | Everything left shifts by one slot | About 360 milliseconds |
| `ArrayDeque.poll()` | Moves the marker for the front | Under 1 millisecond |

- A queue is first in, first out. A stack is last in, first out, like an undo button.
- Don't use Java's old `Stack` class in new code.
- `ArrayDeque` has no `get(i)`.
- `ArrayDeque` is not safe when several threads share it. If one side adds jobs and another takes them, use `ArrayBlockingQueue`, which caps the waiting jobs so it can't grow forever.

If you are still unsure, look at which operation runs most often:

```mermaid
flowchart LR
  Q{"Most frequent operation"} -->|"get by index, iterate"| A["ArrayList"]
  Q -->|"add, take at one or both ends"| D["ArrayDeque"]
  Q -->|"insert, delete at a held node"| L["linked list (rare)"]
```

## Exercises

### Exercise 1: Find the bug in the bracket checker `isBalanced`

This method checks that brackets open and close properly: an opening bracket goes onto the stack, and a closing one is compared with whatever is on top. The AI says "O(n), handles every case, tested with `([]{})` and `(]`". Find the case it missed, write the test, then fix it.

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

::::deep[Solution 1]
At the end of the string it returns `true` without looking at whether any opening brackets are left on the stack. `"(()"` and `"((("` both count as valid. Neither of the AI's two tests reaches this case.

Test: `assertFalse(isBalanced("(()"))`. A full set covers three kinds of mistakes: closing something never opened `"())"`, the wrong kind `"(]"`, and opening without closing `"(()"`. Add the empty string, which should give `true`.

Change the last line to `return stack.isEmpty();`.
::::

### Exercise 2: Find why a report page is slow from a profiler

The page that exports reports has been fast for six months, with 99% of requests done within 60 milliseconds. Then a large customer imports 150,000 rows, that figure goes to 9 seconds, one CPU core sits at 100%, and the log shows no errors. A profiler, a tool that measures where time goes, puts 94% of it in `java.util.LinkedList.node(int)`, called from `ReportService.render`. What does that tell you, what do you do right away, and what is the lasting fix?

::::deep[Solution 2]
`node(int)` is the code inside `get(i)` that walks from node to node until it reaches position `i`. So `render` is looping with `rows.get(i)` over a `LinkedList`. For 150,000 rows that is about 5.6 billion steps. Nobody saw it for six months because no customer had many rows.

What you can do right away is limit the number of rows per export, or move the big reports to a background job.

The lasting fix is to switch to for-each and create `rows` as an `ArrayList`. Add a test with 200,000 rows so that next time you find out before the customer does.
::::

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
