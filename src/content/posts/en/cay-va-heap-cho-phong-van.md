---
title: "Interview practice: binary trees, BSTs and heaps in Java"
description: "Work through one tree problem and one heap problem as if you were in the interview: ask both children and combine, walk level by level, keep the top 100 out of ten million numbers, and the b - a comparator that is wrong without any error."
date: 2026-11-18
area: dsa
level: mid
access: pro
kind: practice
series: backend-fundamentals
tags: [binary-tree, bst, heap, priority-queue, top-k, treemap]
---

> Series **Algorithm interview practice**: **1. Trees and heaps** · [2. Graphs and dynamic programming](/en/posts/do-thi-va-quy-hoach-dong)

:::summary
Most tree problems can be solved by asking the two children first and combining at the parent, and any problem that mentions levels wants a queue. For the K largest elements, keep a min-heap of exactly K. The two places people lose points are skewed trees that overflow the stack and comparators written as a subtraction.
:::

::::sheet
### Four ways to traverse a binary tree
Each node has at most two children. **DFS** follows one branch down with a stack, **BFS** goes level by level with a queue.

| Traversal | Order | Use when |
| --- | --- | --- |
| Preorder | root, left, right | copying, serializing |
| Inorder | left, root, right | reading a BST in sorted order |
| Postorder | left, right, root | computing height, deleting a tree |
| Level order | level by level | printing by level |

### Solving binary tree problems with recursion
The function gets a result from each child and combines them at the parent, so height, diameter and LCA are all O(n). For a very deep tree, use a loop with a stack.

```mermaid
flowchart TD
  Q{"What's asked?"} -->|"Info about the whole tree"| R["Recursion: ask children, combine"]
  Q -->|"By level, nearest root"| B["BFS with a queue"]
  Q -->|"BST, ordered"| I["Inorder or a min-max range"]
  Q -->|"K largest"| H["Heap of size K"]
  Q -->|"Median of a stream"| T["Two heaps"]
```

### Validating a BST with a low, high range
In a **BST**, the whole left subtree is smaller than the node and the whole right subtree is larger. The check therefore has to pass a `(low, high)` range down to each node.

```java
boolean valid(TreeNode n, long low, long high) {
    if (n == null) return true;
    if (n.val <= low || n.val >= high)
        return false;
    return valid(n.left, low, n.val)
        && valid(n.right, n.val, high);
}
```

### Heaps and PriorityQueue in Java
A **heap** is a binary tree stored in an array, and in a min-heap no parent is larger than its children. Reading the smallest is O(1), adding or removing it is O(log n).

- `new PriorityQueue<>()` is a min-heap by default
- For a max-heap, pass `Comparator.reverseOrder()`
- `remove(o)` is O(n), so avoid calling it in a loop
- A `for` loop doesn't follow priority order, so `poll()` one by one

### Finding top-K, the median and the nearest value
Keep a min-heap of K elements to get the K largest. To find the value nearest to x in a changing set, use a `TreeMap`.

| Problem | Approach | Cost |
| --- | --- | --- |
| Top-K largest | Min-heap of size K | O(n log K) |
| Median of a stream | Max-heap and min-heap | O(log n) per add |
| Merge K sorted lists | Heap of each list's first element | O(N log K) |
| Value nearest to x | `floorKey`, `ceilingKey` of `TreeMap` | O(log n) |

### Remember
- DFS uses O(height) memory, BFS uses O(width).
- Inorder on a BST is sorted, so it finds the k-th smallest.
- The two heaps for a median differ by at most one element.
- If the data is in a database, use `ORDER BY ... LIMIT K`.
### Interview points
- Is `PriorityQueue` a min or max-heap? → A min-heap by default.
- How do you get the 100 largest of 10 million? → Use a min-heap of 100, O(n log K).
- What if a median stream doesn't fit in RAM? → Approximate it with t-digest or HDRHistogram.
### Common mistakes
- Recursion on a skewed 100,000-node tree throws `StackOverflowError`.
- A `b - a` comparator overflows and the heap misorders silently.
- A BST check compares only a parent and its direct children.
::::

The interviewer hands you a binary tree and asks: how many edges are on the longest path between any two nodes? This is called the diameter of the tree. You look at it, see far too many pairs of nodes, and start thinking about trying them all.

Try standing on a single node. The longest path through this node has to go as deep as possible on the left and as deep as possible on the right. So it only needs to ask each child one thing: how deep is your side?

## Finding the diameter of a binary tree with recursion

```java
int best = 0;                                 // largest diameter found so far

int height(TreeNode n) {
    if (n == null) return 0;
    int l = height(n.left), r = height(n.right);
    best = Math.max(best, l + r);             // path that bends at this node
    return 1 + Math.max(l, r);                // answer for the parent
}
```

Notice that there are two different numbers. `l + r` is the answer if the path bends here. `1 + max(l, r)` is what the parent needs, because a path that continues upward can only take one branch with it. Plenty of people return the first by mistake and stay stuck for the rest of the session.

Each node is visited once, so it is O(n). Height, lowest common ancestor and "is this tree balanced" are all this function with a different combining step. So when the problem is new to you, say it out loud: "if both children have already answered, what do I do at this node?" The interviewer can hear how you think, and quite often that sentence is the solution.

After the complexity, add a word about the stack. Recursion uses stack in proportion to the height, which is a few dozen levels for a balanced tree, while a skewed tree of 100,000 nodes ends in a `StackOverflowError`. The loop version is in [the recursion post](https://steelreed.com/en/posts/bai-tap-de-quy-va-sap-xep/).

## Level order with a queue, and reading a BST in sorted order

For problems such as "print the tree level by level" or "find the leaf closest to the root", asking both children is no longer convenient, because nodes on one level sit in different branches. Use an `ArrayDeque` as a queue, and each time you take a node out, add its two children at the end. The usual mistake is not reading `queue.size()` into a variable before the `for` loop. That number tells you how many nodes this level has, and it changes as soon as the children start joining.

If the problem says it is a binary search tree (BST), remember that everything on the left is smaller and everything on the right is larger, grandchildren included. Visiting left, root, right gives ascending order, so "the kth smallest element" is just counting to k and stopping.

## Finding the K largest numbers with PriorityQueue

Suppose you have ten million numbers and need the 100 largest. Sorting all of them and taking the first 100 is correct but wasteful. You only have to keep the 100 largest so far. When a new number arrives, compare it with the smallest of those and replace that one if the new number is larger.

A heap shows you its smallest element immediately, and in Java that is `PriorityQueue`. By default the smallest is at the front (a min-heap), which happens to be the one you want to drop:

```java
static int kthLargest(int[] nums, int k) {                       // [3,2,1,5,6,4], k=2 -> 5
    PriorityQueue<Integer> heap = new PriorityQueue<>();         // min-heap
    for (int x : nums) {
        heap.offer(x);
        if (heap.size() > k) heap.poll();                        // drop the smallest
    }
    return heap.peek();
}
```

Using a min-heap to find large numbers sounds backwards, so interviewers like to ask about it. The cost is O(n log K), you only hold K numbers in memory, and it works even when the numbers arrive one by one from a stream.

A heap only knows its front element. Print it with a `for` loop and the order looks random; for real order you have to `poll()` one at a time. If the question is "the last booking before 10 o'clock", a heap can't help, and you want a [`TreeMap`](https://steelreed.com/en/posts/treemap-comparator-va-iterator/) with `floorKey`.

To have the largest in front, reverse the comparator. This version is all over the internet, and it works until the day a large negative number shows up:

```java
PriorityQueue<Integer> max = new PriorityQueue<>((a, b) -> b - a);
max.offer(-2_000_000_000);
max.offer(2_000_000_000);
max.peek();                                   // -2000000000
```

Two billion minus negative two billion is four billion, which doesn't fit in an `int` and wraps around to a negative number. So the heap puts negative two billion first. There is no exception, only a wrong result. Write `new PriorityQueue<>(Comparator.reverseOrder())` instead. It doesn't subtract, so it can't overflow.

## Exercises

### Exercise 1: Find the bug in the BST check `isValidBST`

The AI wrote a function that checks whether a tree is a BST, with the note "O(n), tested on 3 sample trees". Find a tree that makes it answer wrongly, then fix it.

```java
static boolean isValidBST(TreeNode n) {
    if (n == null) return true;
    if (n.left != null && n.left.val >= n.val) return false;
    if (n.right != null && n.right.val <= n.val) return false;
    return isValidBST(n.left) && isValidBST(n.right);
}
```

::::deep[Solution 1]
Take root `5`, left child `4`, right child `6`, and give `6` a left child `3`. Every parent and child pair is fine, but `3` sits in the right branch of `5`. The function returns `true` and the answer is `false`.

Comparing with the parent alone isn't enough: each node has to fall inside the range allowed by all the nodes above it. Pass that range down:

```java
static boolean isValidBST(TreeNode n, long low, long high) {  // call with Long.MIN_VALUE, Long.MAX_VALUE
    if (n == null) return true;
    if (n.val <= low || n.val >= high) return false;            // long: handles Integer.MIN_VALUE
    return isValidBST(n.left, low, n.val) && isValidBST(n.right, n.val, high);
}
```

Another way is to visit left, root, right and check that the values are strictly increasing.
::::

### Exercise 2: Get the top 10 products from 50 million rows

A table holds 50 million events and you need today's 10 best-selling products. The AI offers three ways: (A) load everything into Java and `sort`; (B) load everything into Java and use a min-heap of 10; (C) `GROUP BY product_id ORDER BY total DESC LIMIT 10` in the database. Which one do you choose, and when would you switch?

::::deep[Solution 2]
Choose (C). The data is already in the database, so let the database add it up and don't pull 50 million rows over the network. An index that suits the date condition, or a daily summary table, makes it faster still.

Switch to a heap when the data is a stream, read from Kafka for example, and isn't in a table yet. You still have to count per product in a `HashMap` first, and only then run the totals through a heap of 10. The heap doesn't replace the counting.

(A) never beats (B) if you only need 10 rows.
::::

### Exercise 3: Compute the median of a stream

Design a class with `addNum(int)` and `findMedian()`, called alternately millions of times. State the idea and the complexity before you write code or ask an AI for it.

::::deep[Solution 3]
Split the numbers into two halves. The lower half goes into a max-heap `low`, the upper half into a min-heap `high`, and `low` may hold at most one more. The median is right at the front of the two heaps, so `findMedian` is O(1) and `addNum` is O(log n).

```java
PriorityQueue<Integer> low = new PriorityQueue<>(Comparator.reverseOrder());
PriorityQueue<Integer> high = new PriorityQueue<>();

void addNum(int x) {
    low.offer(x);
    high.offer(low.poll());                    // largest of the low half moves up
    if (high.size() > low.size()) low.offer(high.poll());
}
double findMedian() {
    return low.size() > high.size() ? low.peek() : (low.peek() + (long) high.peek()) / 2.0;
}
```

The `(long)` keeps the sum of two large numbers from overflowing. To check it, feed in 10,000 random numbers and after each one compare with sorting the whole list and taking the middle.
::::

## Useful phrases for interviews

- "An inorder traversal of a BST gives the keys in sorted order."
- "I'd use a queue for level order; the queue size at the start of each loop is the level size."
- "On a skewed tree the recursion depth is n, so I'd switch to an explicit stack."
- "To validate a BST I pass down a lower and an upper bound, not just compare with the children."
- "The lowest common ancestor is the node where the paths to p and q split."
- "Java's priority queue is a min-heap by default; for a max-heap I pass reverseOrder."
- "For top-K largest I keep a min-heap of size K, which is O(n log K)."
- "For a running median I keep two heaps balanced within one element."
- "TreeMap is a red-black tree, so floor and ceiling queries are O(log n)."
- "I avoid subtraction in comparators because it can overflow."
