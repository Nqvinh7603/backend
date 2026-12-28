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

The end-of-day job goes through 100,000 orders with a `for` loop that calls `orders.get(i)` each time around. `orders` is an `ArrayList`, and the loop takes a few milliseconds. Then someone reads that `LinkedList` is faster at inserting, and changes one word where the list is created. The result is still correct, but just walking through the list now takes more than 4 seconds (measured on JDK 25; your machine will give a different number).

Both classes are lists, and both have `get`, `add` and `remove`. They differ in how they store the data.

## How arrays and linked lists store data in memory

An array is a row of numbered memory cells right next to each other. To get the 500th element, the machine computes its address and reads that cell directly, whether the array has a thousand elements or a million. `ArrayList` keeps an array inside, and when it is full it creates a bigger one and copies everything over.

In a linked list, each element lives somewhere of its own, together with the address of the next one. An element plus that address is called a node. To reach the 500th element you have to pass through the 499 before it. Java's `LinkedList` is linked in both directions, so it can start from whichever end is closer, but it still has to walk.

That loop calls `get(0)`, `get(1)`, `get(2)` and so on, and each call starts walking from one end again. That is 100,000 calls with an average of 25,000 steps, 2.5 billion steps in total.

People write the cost of `get` on an array as O(1), meaning it doesn't get slower as the list grows, and on a linked list as O(n), meaning twice the length takes twice the time. Put an O(n) operation inside a loop that runs n times and you get O(n²). The [post on Big-O](https://steelreed.com/en/posts/thuat-toan-co-ban/) explains this from the beginning.

Write `for (Order o : orders)` and even the `LinkedList` finishes in a few milliseconds, because the loop remembers which node it is at and just takes the next step. Unless you really need the index, write it this way.

## The cost of inserting into a LinkedList and an ArrayList

The claim that "a linked list inserts in O(1)" is only true when you already hold the node at the insertion point. Then inserting means changing a few addresses. But you have to get to that node first, and the walk is O(n).

To insert in the middle, an `ArrayList` has to push everything after that point back by one cell, which is also O(n). On a real machine, moving the elements of an array is faster than walking from node to node. Each time the CPU reads memory it fetches a block of 64 neighbouring bytes, so when you move along an array the next cell is usually there already. Nodes are scattered, so each step may have to wait about 100 nanoseconds, while something already fetched takes around 1.

So I use `ArrayList` almost all the time. Reading by position, adding at the end and going through the whole list are all fast. Places that really need a `LinkedList` are rare.

## Using ArrayDeque as a queue and a stack in Java

`ArrayList` is slow when you take elements from the front of the list. Say it holds 100,000 waiting jobs and you call `jobs.remove(0)` to take the first one. Each time, everything that is left moves up by one cell. Emptying the list takes about 360 milliseconds.

First in, first out, like people waiting for tickets, is a queue. Java has `ArrayDeque` for that. It uses an array too, but it remembers which cell the front of the line is in, so taking a job only moves that marker. The same 100,000 jobs are gone in less than 1 millisecond. The same class also works as a stack, where the last one in is the first one out, like a pile of plates:

```java
Queue<Job> jobs = new ArrayDeque<>();        // queue
jobs.offer(job);                             // add at the back
Job next = jobs.poll();                      // take from the front, null if empty

Deque<String> stack = new ArrayDeque<>();    // stack
stack.push("a");
stack.push("b");
stack.pop();                                 // "b"
```

The undo button in an editor is a stack: the last thing you did is the first to be undone. Java also has a class named `Stack` from its earliest versions, and new code shouldn't use it.

`ArrayDeque` has no `get(i)`, and it isn't safe when several threads (lines of execution) share it. When one side hands out work and another picks it up, use `ArrayBlockingQueue`, which limits how many jobs can wait so it doesn't grow forever.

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
