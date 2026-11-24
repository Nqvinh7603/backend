---
title: "Interview practice: binary trees, BSTs and heaps in Java"
description: "Nine LeetCode-style interview problems on trees and heaps: recursive and stack-based traversal, level-order BFS, BST validation, LCA, height and diameter, top-K, merging K sorted lists, the median of a stream with two heaps, and TreeMap as a balanced BST. Each one has the idea, tested Java 21 code, complexity and edge cases."
date: 2026-11-18
area: dsa
level: mid
kind: practice
series: backend-fundamentals
tags: [binary-tree, bst, heap, priority-queue, top-k, treemap]
---

> Series **Algorithm interview practice**: **1. Trees and heaps** · [2. Graphs and dynamic programming](/en/posts/do-thi-va-quy-hoach-dong)

Nine common interview problems on binary trees, binary search trees (BSTs) and heaps, each with a short problem statement, how to recognise it, a tested Java 21 solution, complexity and edge cases. After reading, you can look at a problem and know whether it wants recursion, BFS or a `PriorityQueue`. Read first: [recursion and the call stack](/en/posts/de-quy-va-tim-kiem-nhi-phan), [stacks and queues](/en/posts/cau-truc-du-lieu), [TreeMap and Comparator](/en/posts/treemap-comparator-va-iterator).

:::summary
- Most tree problems are the recursion "ask both children, then combine" (height, diameter, LCA), O(n); "by level" or "closest to the root" means BFS.
- BST: inorder traversal gives sorted order. Validating a BST means passing a **(min, max) range** down, not just comparing with direct children.
- `PriorityQueue` is a **min-heap** by default; a max-heap needs `Comparator.reverseOrder()`. `offer`/`poll` O(log n), `peek` O(1).
- Top-K largest: keep a min-heap of size K, O(n log K). Median of a stream: two heaps that differ by at most one element.
- Trap #1: recursion on a skewed tree (depth n) overflows the stack; a comparator written as `b - a` overflows.

**Picture it:** a tree is a company org chart: to learn something about a whole department, the manager asks the two team leads and combines their answers. A heap is an emergency room: the most urgent patient is called first, without sorting the whole queue.
:::

**At a glance:**

```mermaid
flowchart TD
  Q{"What does it ask?"} -->|"Fact about whole tree"| R["Recursion: ask children, combine"]
  Q -->|"By level, closest to root"| B["BFS with a queue"]
  Q -->|"Ordering, BST"| I["Inorder or min-max range"]
  Q -->|"K largest or smallest"| H["Heap of size K"]
  Q -->|"Median of a stream"| T["Two heaps"]
  Q -->|"Nearest range or key"| M["TreeMap floor, ceiling"]
  R --> S["Skewed tree: explicit stack"]
```

::::sheet
### Traversing a binary tree
Each node has at most two children. **DFS** goes deep with a stack (or the call stack), **BFS** goes level by level with a queue.

| Traversal | Order | Use when |
| --- | --- | --- |
| Preorder | root, left, right | copy, serialize |
| Inorder | left, root, right | BST in sorted order |
| Postorder | left, right, root | height, deleting a tree |
| Level order | level by level | print by level, nearest root |

### Ask both children, combine
Most tree problems are the recursion **ask both children, then combine**: height, diameter and LCA are all O(n). A skewed tree of depth n needs an explicit stack.

```mermaid
flowchart TD
  Q{"What's asked?"} -->|"Info about the whole tree"| R["Recursion: ask children, combine"]
  Q -->|"By level, nearest root"| B["BFS with a queue"]
  Q -->|"BST, ordered"| I["Inorder or a min-max range"]
  Q -->|"K largest"| H["Heap of size K"]
  Q -->|"Median of a stream"| T["Two heaps"]
```

### Validate a BST with a range
**BST**: every node on the left is smaller, every node on the right larger, across **the whole subtree**. Pass a `(low, high)` range down, don't just compare direct children.

```java
boolean valid(TreeNode n, long low, long high) {
    if (n == null) return true;
    if (n.val <= low || n.val >= high)
        return false;
    return valid(n.left, low, n.val)
        && valid(n.right, n.val, high);
}
```

### Heaps and PriorityQueue
A **heap** is a nearly complete tree stored in an array, each parent smaller than its children (min-heap). Peek the smallest in O(1), add or remove in O(log n).

- `new PriorityQueue<>()` is a **min-heap** by default
- Max-heap: `Comparator.reverseOrder()`
- `remove(o)` of an arbitrary element is O(n): avoid it in loops
- A `for` loop isn't in priority order; `poll()` one by one

### Top-K, median, TreeMap
Keep a **min-heap of size K** for the K largest: its root is the one to throw out. For "nearest to x" on a changing set, use a `TreeMap`.

| Problem | Approach | Cost |
| --- | --- | --- |
| Top-K largest | Min-heap of size K | O(n log K) |
| Median of a stream | Max-heap + min-heap | Add O(log n) |
| Merge K lists | Heap of list heads | O(N log k) |
| Neighbours ≤ x, ≥ x | `TreeMap` floor, ceiling | O(log n) |

### Remember
- DFS costs O(height), BFS costs O(width).
- BST inorder is sorted: use it for the k-th smallest.
- The median's two heaps differ by at most one element.
- Data in a DB: let `ORDER BY ... LIMIT K` on an index do it.
### Interview points
- Is `PriorityQueue` a min or max-heap? → Min-heap; pass `reverseOrder()` for max.
- 100 largest of 10 million? → Min-heap of size 100, O(n log K).
- Stream median too big for RAM? → Bucket counts, or t-digest, HDRHistogram.
### Common mistakes
- Recursion on a skewed 100,000-node tree: `StackOverflowError`.
- A comparator written as `b - a`: overflow, the heap misorders silently.
- Validating a BST by comparing only parent and direct children.
::::

## 1. Binary trees: traversal and recursion

**Key idea:** four traversals (preorder, inorder, postorder, level order) and one recursive template cover almost every problem. Be ready with the stack version too, because interviewers like to follow up with "now without recursion".

A binary tree: each node has at most two children, `left` and `right`. All problems below share this node class:

```java
class TreeNode {
    int val; TreeNode left, right;
    TreeNode(int val) { this.val = val; }
    TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
}
```

| Traversal | Order | Use it for |
| --- | --- | --- |
| Preorder | node, left, right | copying a tree, serialization |
| Inorder | left, node, right | a BST in sorted order |
| Postorder | left, right, node | bottom-up results: height, deleting a tree |
| Level order | level by level, left to right | distance from the root, printing by level |

### 1.1. Inorder and preorder traversal (similar to LeetCode 94, 144)

**Problem:** given the root of a binary tree, return its values in inorder (and preorder). Also do it without recursion.

**Idea:** the recursive version copies the definition. The iterative one swaps the call stack for an `ArrayDeque` (see [why not `Stack`](/en/posts/java-collections-ben-trong-jdk)). Inorder goes left as far as possible, takes a node, then turns right; preorder pushes the right child first so the left child pops first.

::::deep[Iterative inorder solution with ArrayDeque]

```java
import java.util.*;

public class Main {
    static class TreeNode {
        int val; TreeNode left, right;
        TreeNode(int val) { this.val = val; }
        TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
    }

    static List<Integer> inorderIterative(TreeNode root) {
        List<Integer> out = new ArrayList<>();
        Deque<TreeNode> stack = new ArrayDeque<>();
        TreeNode cur = root;
        while (cur != null || !stack.isEmpty()) {
            while (cur != null) {          // go as far left as possible
                stack.push(cur);
                cur = cur.left;
            }
            cur = stack.pop();             // leftmost unvisited node
            out.add(cur.val);
            cur = cur.right;               // then its right subtree
        }
        return out;
    }

    //        4
    //      2   6
    //     1 3 5 7
    static TreeNode sample() {
        return new TreeNode(4, new TreeNode(2, new TreeNode(1), new TreeNode(3)),
                               new TreeNode(6, new TreeNode(5), new TreeNode(7)));
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }


    public static void main(String[] args) {
        check("[1, 2, 3, 4, 5, 6, 7]", inorderIterative(sample()));
        check("[]", inorderIterative(null));
        check("[1, 2, 3]", inorderIterative(new TreeNode(1, null, new TreeNode(2, null, new TreeNode(3)))));
    }
}
```

::::

::::deep[Recursive version and preorder with a stack]
```java
import java.util.*;

public class Main {
    static class TreeNode {
        int val; TreeNode left, right;
        TreeNode(int val) { this.val = val; }
        TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
    }

    static List<Integer> inorderRecursive(TreeNode root) {
        List<Integer> out = new ArrayList<>();
        inorder(root, out);
        return out;
    }
    private static void inorder(TreeNode node, List<Integer> out) {
        if (node == null) return;
        inorder(node.left, out);
        out.add(node.val);
        inorder(node.right, out);
    }

    static List<Integer> preorderIterative(TreeNode root) {
        List<Integer> out = new ArrayList<>();
        if (root == null) return out;
        Deque<TreeNode> stack = new ArrayDeque<>();
        stack.push(root);
        while (!stack.isEmpty()) {
            TreeNode node = stack.pop();
            out.add(node.val);
            if (node.right != null) stack.push(node.right); // right first so left pops first
            if (node.left != null) stack.push(node.left);
        }
        return out;
    }

    //        4
    //      2   6
    //     1 3 5 7
    static TreeNode sample() {
        return new TreeNode(4, new TreeNode(2, new TreeNode(1), new TreeNode(3)),
                               new TreeNode(6, new TreeNode(5), new TreeNode(7)));
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        check("[1, 2, 3, 4, 5, 6, 7]", inorderRecursive(sample()));
        check("[4, 2, 1, 3, 6, 5, 7]", preorderIterative(sample()));
        check("[]", preorderIterative(null));
    }
}
```

Postorder with a stack is slightly trickier. Quick trick: run a "node, right, left" preorder and reverse the result.
::::

**Complexity:** O(n) time, O(h) space where h is the tree height: O(log n) when balanced, O(n) when skewed.

**Edge cases:** an empty tree; a tree skewed entirely to one side.

:::pitfall[Recursion on a skewed tree overflows the stack]{level=mid}
An unbalanced tree can be as deep as it has nodes. I measured on JDK 21 with the default stack: recursive `maxDepth` handled a skewed tree of 10,000 nodes but threw `StackOverflowError` at 100,000 nodes. For trees built from user data (categories, comment threads), use the iterative version. See also [the JVM call stack](/en/posts/de-quy-va-tim-kiem-nhi-phan) and [removing recursion](/en/posts/bai-tap-de-quy-va-sap-xep).
:::

### 1.2. Level order traversal (similar to LeetCode 102)

**Problem:** return the node values level by level, each level as its own list, left to right.

**Idea:** BFS with a queue. The key trick: read `queue.size()` **before** the for loop; that is exactly the number of nodes on the current level.

::::deep[Level-order solution]

```java
import java.util.*;

public class Main {
    static class TreeNode {
        int val; TreeNode left, right;
        TreeNode(int val) { this.val = val; }
        TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
    }

    static List<List<Integer>> levelOrder(TreeNode root) {
        List<List<Integer>> levels = new ArrayList<>();
        if (root == null) return levels;
        Queue<TreeNode> queue = new ArrayDeque<>();
        queue.offer(root);
        while (!queue.isEmpty()) {
            int size = queue.size();               // nodes on the current level
            List<Integer> level = new ArrayList<>(size);
            for (int i = 0; i < size; i++) {
                TreeNode node = queue.poll();
                level.add(node.val);
                if (node.left != null) queue.offer(node.left);
                if (node.right != null) queue.offer(node.right);
            }
            levels.add(level);
        }
        return levels;
    }

    //        4
    //      2   6
    //     1 3 5 7
    static TreeNode sample() {
        return new TreeNode(4, new TreeNode(2, new TreeNode(1), new TreeNode(3)),
                               new TreeNode(6, new TreeNode(5), new TreeNode(7)));
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        check("[[4], [2, 6], [1, 3, 5, 7]]", levelOrder(sample()));
        check("[]", levelOrder(null));
        check("[[1], [2], [3]]", levelOrder(new TreeNode(1, null, new TreeNode(2, null, new TreeNode(3)))));
    }
}
```

::::

**Complexity:** O(n) time, O(w) space where w is the maximum width (about n/2 on the last level of a full tree).

**Edge cases:** an empty tree; a skewed tree. Same template: right side view, zigzag order, minimum depth.

### 1.3. Height and diameter (similar to LeetCode 104, 543)

**Problem:** compute the height of the tree (nodes on the longest root-to-leaf path) and its diameter (edges on the longest path between any two nodes).

**Idea:** the "ask both children, combine" template. The longest path **through** a node has `height(left) + height(right)` edges; compute heights bottom-up and update the record along the way, in a single pass.

::::deep[Height and diameter solution]

```java
import java.util.*;

public class Main {
    static class TreeNode {
        int val; TreeNode left, right;
        TreeNode(int val) { this.val = val; }
        TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
    }

    static int maxDepth(TreeNode root) {
        if (root == null) return 0;
        return 1 + Math.max(maxDepth(root.left), maxDepth(root.right));
    }

    static int diameter(TreeNode root) {
        int[] best = {0};
        height(root, best);
        return best[0];
    }
    private static int height(TreeNode node, int[] best) {
        if (node == null) return 0;
        int l = height(node.left, best);
        int r = height(node.right, best);
        best[0] = Math.max(best[0], l + r);   // longest path through this node (in edges)
        return 1 + Math.max(l, r);
    }

    //        4
    //      2   6
    //     1 3 5 7
    static TreeNode sample() {
        return new TreeNode(4, new TreeNode(2, new TreeNode(1), new TreeNode(3)),
                               new TreeNode(6, new TreeNode(5), new TreeNode(7)));
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        check(3, maxDepth(sample()));
        check(4, diameter(sample()));
        check(0, diameter(new TreeNode(1)));
        // longest path (4-3-2-5-6) does not pass through the root 1
        TreeNode offRoot = new TreeNode(1, new TreeNode(2, new TreeNode(3, new TreeNode(4), null),
                                                       new TreeNode(5, null, new TreeNode(6))), null);
        check(4, diameter(offRoot));
    }
}
```

::::

**Complexity:** O(n) time, O(h) space. Calling `maxDepth` separately for every node turns it into O(n²) on a skewed tree.

**Edge cases:** the diameter **does not have to pass through the root**; a single-node tree has diameter 0.

## 2. Binary search trees (BST)

**Key idea:** in a BST every node on the left is smaller and every node on the right is larger, across the **whole subtree**, not just the direct child. That property makes inorder sorted and lets you discard half the tree at each step, like binary search.

Search, insert and delete on a BST cost O(h): O(log n) when balanced, O(n) when skewed (insert a sorted sequence and you get a "linked list"). That is why libraries use **self-balancing** trees: `TreeMap` is a red-black tree.

### 2.1. Validate a binary search tree (similar to LeetCode 98)

**Problem:** given a binary tree, check whether it is a valid BST with no duplicate values.

**Idea:** each node must lie in an open range `(low, high)` set by its ancestors. Going left, the upper bound becomes the node's value; going right, the lower bound does. Bounds are `long` so nodes holding `Integer.MIN_VALUE`/`MAX_VALUE` are handled correctly.

```java
import java.util.*;

public class Main {
    static class TreeNode {
        int val; TreeNode left, right;
        TreeNode(int val) { this.val = val; }
        TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
    }

    static boolean isValidBST(TreeNode root) {
        return valid(root, Long.MIN_VALUE, Long.MAX_VALUE);
    }
    private static boolean valid(TreeNode node, long low, long high) {
        if (node == null) return true;
        if (node.val <= low || node.val >= high) return false;
        return valid(node.left, low, node.val) && valid(node.right, node.val, high);
    }

    //        4
    //      2   6
    //     1 3 5 7
    static TreeNode sample() {
        return new TreeNode(4, new TreeNode(2, new TreeNode(1), new TreeNode(3)),
                               new TreeNode(6, new TreeNode(5), new TreeNode(7)));
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        check(true, isValidBST(sample()));
        // 3 sits in the right subtree of 5: every parent-child pair looks fine, but it's not a BST
        check(false, isValidBST(new TreeNode(5, new TreeNode(4), new TreeNode(6, new TreeNode(3), new TreeNode(7)))));
        check(false, isValidBST(new TreeNode(2, new TreeNode(2), null)));
        check(true, isValidBST(new TreeNode(Integer.MAX_VALUE, new TreeNode(Integer.MIN_VALUE), null)));
    }
}
```

**Complexity:** O(n) time, O(h) space. Alternative: traverse inorder and check the sequence is strictly increasing.

**Edge cases:** an empty tree is a BST; duplicates are invalid; the `int` boundary values.

:::pitfall[Validating a BST by comparing only direct children is wrong]{level=mid}
Root `5`, left child `4`, right child `6`, and `6` has a left child `3`. Every parent-child pair is in order, but `3` sits in the **right** subtree of `5`, so this is not a BST. A solution that checks `left.val < node.val < right.val` returns `true`, which is wrong.
:::

### 2.2. Lowest common ancestor (similar to LeetCode 236, 235)

**Problem:** given two nodes `p` and `q` in a tree, find their lowest common ancestor (LCA). That is the deepest node that has both `p` and `q` in its subtree (a node counts as its own ancestor).

**Idea for a general tree:** ask both children. If both sides found a node, the current node is the split point, which is the LCA; if only one side did, pass its result up.

```java
import java.util.*;

public class Main {
    static class TreeNode {
        int val; TreeNode left, right;
        TreeNode(int val) { this.val = val; }
        TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
    }

    static TreeNode lca(TreeNode root, TreeNode p, TreeNode q) {
        if (root == null || root == p || root == q) return root;
        TreeNode left = lca(root.left, p, q);
        TreeNode right = lca(root.right, p, q);
        if (left != null && right != null) return root; // p and q on different sides
        return left != null ? left : right;
    }

    //        4
    //      2   6
    //     1 3 5 7
    static TreeNode sample() {
        return new TreeNode(4, new TreeNode(2, new TreeNode(1), new TreeNode(3)),
                               new TreeNode(6, new TreeNode(5), new TreeNode(7)));
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        TreeNode root = sample();
        TreeNode n1 = root.left.left, n3 = root.left.right, n7 = root.right.right;
        check(2, lca(root, n1, n3).val);
        check(4, lca(root, n1, n7).val);
        check(2, lca(root, root.left, n3).val);   // one node is the ancestor of the other
    }
}
```

**Idea for a BST:** if both values are smaller than the node go left, if both are larger go right, otherwise you are at the split point.

```java
import java.util.*;

public class Main {
    static class TreeNode {
        int val; TreeNode left, right;
        TreeNode(int val) { this.val = val; }
        TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
    }

    static TreeNode lcaBST(TreeNode root, int p, int q) {
        TreeNode cur = root;
        while (cur != null) {
            if (p < cur.val && q < cur.val) cur = cur.left;
            else if (p > cur.val && q > cur.val) cur = cur.right;
            else return cur;                 // split point
        }
        return null;
    }

    //        4
    //      2   6
    //     1 3 5 7
    static TreeNode sample() {
        return new TreeNode(4, new TreeNode(2, new TreeNode(1), new TreeNode(3)),
                               new TreeNode(6, new TreeNode(5), new TreeNode(7)));
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        check(6, lcaBST(sample(), 5, 7).val);
        check(4, lcaBST(sample(), 1, 7).val);
        check(2, lcaBST(sample(), 2, 3).val);
    }
}
```

**Complexity:** general tree O(n) time, O(h) stack; BST O(h) time, O(1) space.

**Edge cases:** `p` is an ancestor of `q` (return `p`); the solution assumes both nodes are in the tree, otherwise you must count how many were found.

## 3. Heaps and `PriorityQueue`

**Key idea:** a heap is a nearly complete binary tree where each parent is smaller (min-heap) or larger (max-heap) than its children, stored in an array. Peeking at the minimum is O(1) and insert/remove is O(log n): cheaper than keeping the whole sequence sorted.

In the array, node `i` has children at `2i + 1`, `2i + 2` and its parent at `(i - 1) / 2`. Insert puts the element at the end and "sifts it up"; removing the root moves the last element to the top and "sifts it down". Building a heap from n existing elements costs O(n).

| Task | Java |
| --- | --- |
| Min-heap of numbers | `new PriorityQueue<Integer>()` |
| Max-heap of numbers | `new PriorityQueue<Integer>(Comparator.reverseOrder())` |
| Heap by a field | `new PriorityQueue<>(Comparator.comparingInt(Task::priority))` |
| Add, remove, look | `offer` O(log n), `poll` O(log n), `peek` O(1) |
| Remove an arbitrary element | `remove(o)` O(n): avoid it inside loops |

:::pitfall[A comparator written with subtraction overflows]{level=mid}
`(a, b) -> b - a` for a max-heap looks neat but breaks with large values of opposite sign: `Integer.MIN_VALUE - 1` overflows to a positive number and the heap orders things wrongly without any error. Use `Comparator.reverseOrder()`, `Integer.compare(b, a)` or `Comparator.comparingInt(...)`. More comparator traps in [Merge sort, Quick sort](/en/posts/thuat-toan-co-ban-phan-2).
:::

:::til[Iterating a PriorityQueue does not give sorted order]{level=junior}
`for (x : pq)`, `pq.toString()` and `pq.stream()` follow the heap's array order, not priority order; only repeated `poll()` gives the right order. I added 5, 4, 3, 2, 1 to a min-heap and printed it: `[1, 2, 4, 5, 3]`.
:::

### 3.1. Kth largest element and top-K frequent (similar to LeetCode 215, 347)

**Problem:** (a) given an array, find the kth largest element (duplicates count). (b) given an array, return the k values that occur most often.

**Idea:** keep a **min-heap of size k**. Its root is the smallest of the k largest values seen so far; a larger value pushes the root out. It sounds backwards but it's right: the thing to throw away is the smallest.

```java
import java.util.*;

public class Main {
    static int kthLargest(int[] nums, int k) {
        PriorityQueue<Integer> minHeap = new PriorityQueue<>();  // keeps the k largest seen so far
        for (int x : nums) {
            minHeap.offer(x);
            if (minHeap.size() > k) minHeap.poll();              // drop the smallest
        }
        return minHeap.peek();
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        check(5, kthLargest(new int[]{3, 2, 1, 5, 6, 4}, 2));
        check(4, kthLargest(new int[]{3, 2, 3, 1, 2, 4, 5, 5, 6}, 4));
        check(1, kthLargest(new int[]{3, 1, 2}, 3));
    }
}
```

::::deep[Solution for top-K frequent]
Count frequencies with `HashMap.merge`, then apply the same size-k heap template, comparing by count.

```java
import java.util.*;

public class Main {
    static int[] topKFrequent(int[] nums, int k) {
        Map<Integer, Integer> freq = new HashMap<>();
        for (int x : nums) freq.merge(x, 1, Integer::sum);
        PriorityQueue<Map.Entry<Integer, Integer>> heap =
                new PriorityQueue<>(Map.Entry.comparingByValue());  // min-heap by count
        for (Map.Entry<Integer, Integer> e : freq.entrySet()) {
            heap.offer(e);
            if (heap.size() > k) heap.poll();
        }
        int[] out = new int[heap.size()];
        for (int i = out.length - 1; i >= 0; i--) out[i] = heap.poll().getKey(); // most frequent first
        return out;
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        check("[1, 2]", Arrays.toString(topKFrequent(new int[]{1, 1, 1, 2, 2, 3}, 2)));
        check("[7]", Arrays.toString(topKFrequent(new int[]{7}, 1)));
    }
}
```

Complexity O(n + m log k), where m is the number of distinct values. There is an O(n) bucket-sort approach: a `List[]` indexed by frequency (a frequency never exceeds n), read from the end.
::::

**Complexity:** O(n log k) time, O(k) space.

**Edge cases:** `k = n` (return the smallest); duplicates; `k` larger than the number of elements.

:::tradeoff[A heap of size K or sorting everything]{level=mid}
- **Heap of K**: O(n log K), O(K) memory, works on a **stream** of unknown length. Pick it when K is much smaller than n.
- **Sort**: O(n log n), needs all data in memory, but it's one line and gives the full order.
- **Quickselect**: O(n) on average, O(n²) worst case, and it reorders the array.

If the data lives in a database, let `ORDER BY ... LIMIT K` with an index do it (see [sorting in the database or the application](/en/posts/thuat-toan-co-ban-phan-2)).
:::

### 3.2. Merge K sorted lists (similar to LeetCode 23)

**Problem:** given k linked lists, each sorted ascending, merge them into one sorted list.

**Idea:** the heap holds the head of each list. Take the smallest node, append it to the result, then push its next node; the heap never holds more than k elements. This is the "k-way merge" step of [external sort](/en/posts/thuat-toan-co-ban-phan-2).

::::deep[Merge K lists solution]

```java
import java.util.*;

public class Main {
    static class ListNode {
        int val; ListNode next;
        ListNode(int val) { this.val = val; }
    }
    static ListNode list(int... vals) {
        ListNode dummy = new ListNode(0), cur = dummy;
        for (int v : vals) { cur.next = new ListNode(v); cur = cur.next; }
        return dummy.next;
    }
    static List<Integer> toList(ListNode node) {
        List<Integer> out = new ArrayList<>();
        for (; node != null; node = node.next) out.add(node.val);
        return out;
    }

    static ListNode mergeKLists(ListNode[] lists) {
        PriorityQueue<ListNode> heap = new PriorityQueue<>(Comparator.comparingInt(n -> n.val));
        for (ListNode head : lists) if (head != null) heap.offer(head);
        ListNode dummy = new ListNode(0), tail = dummy;
        while (!heap.isEmpty()) {
            ListNode smallest = heap.poll();
            tail.next = smallest;
            tail = smallest;
            if (smallest.next != null) heap.offer(smallest.next);
        }
        return dummy.next;
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        check("[1, 1, 2, 3, 4, 4, 5, 6]", toList(mergeKLists(new ListNode[]{list(1, 4, 5), list(1, 3, 4), list(2, 6)})));
        check("[]", toList(mergeKLists(new ListNode[]{})));
        check("[1, 2]", toList(mergeKLists(new ListNode[]{null, list(1, 2)})));
    }
}
```

::::

**Complexity:** O(N log k) where N is the total number of nodes; O(k) space.

**Edge cases:** an empty array; `null` entries in the array (`offer(null)` throws `NullPointerException`); a single list.

### 3.3. Median of a data stream (similar to LeetCode 295)

**Problem:** design a class that receives numbers one at a time (`addNum`) and returns the median of everything received so far at any moment (`findMedian`).

**Idea:** the lower half lives in a **max-heap** `low`, the upper half in a **min-heap** `high`. Keep two invariants: everything in `low` ≤ everything in `high`, and `low` has at most one more element than `high`. The median sits at the two roots.

::::deep[MedianFinder solution and a randomised check]
```java
import java.util.*;

public class Main {
    static class MedianFinder {
        private final PriorityQueue<Integer> low = new PriorityQueue<>(Comparator.reverseOrder()); // max-heap
        private final PriorityQueue<Integer> high = new PriorityQueue<>();                         // min-heap

        void addNum(int num) {
            low.offer(num);
            high.offer(low.poll());              // the largest of the low half moves up
            if (high.size() > low.size()) low.offer(high.poll()); // low may hold one extra
        }

        double findMedian() {
            if (low.size() > high.size()) return low.peek();
            return ((long) low.peek() + high.peek()) / 2.0;
        }
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        MedianFinder mf = new MedianFinder();
        mf.addNum(1); check(1.0, mf.findMedian());
        mf.addNum(2); check(1.5, mf.findMedian());
        mf.addNum(3); check(2.0, mf.findMedian());
        MedianFinder big = new MedianFinder();
        big.addNum(Integer.MAX_VALUE); big.addNum(Integer.MAX_VALUE);
        check((double) Integer.MAX_VALUE, big.findMedian());   // no int overflow
    }
}
```

The trick "always go through `low`, then push its top up to `high`" avoids comparing `num` with both roots: the ordering between the halves holds automatically. I checked it by adding 2,000 random numbers in [-1000, 1000] and comparing after each insert with the median computed by sorting: all matched.
::::

**Complexity:** `addNum` O(log n), `findMedian` O(1), O(n) memory.

**Edge cases:** adding two large numbers overflows: cast to `long` before adding; calling `findMedian` before any number arrives.

## 4. `TreeMap`: a balanced BST out of the box

**Key idea:** when a problem needs "the nearest element ≤ x or ≥ x" over a changing set, use `TreeMap`/`TreeSet`: every operation is O(log n), with `floorKey`, `ceilingKey`, `headMap`, `tailMap` built in. API details in [TreeMap, Comparator and Iterator](/en/posts/treemap-comparator-va-iterator).

### 4.1. A calendar without overlapping bookings (similar to LeetCode 729)

**Problem:** design a calendar that receives booking requests `[start, end)`. Accept a booking if it doesn't overlap any existing one, otherwise reject it.

**Idea:** store `start → end` in a `TreeMap`. A new interval can only clash with **two** neighbours: the booking that starts just before it (`floorEntry`) and the one just after (`ceilingKey`).

```java
import java.util.*;

public class Main {
    static class MyCalendar {
        private final TreeMap<Integer, Integer> bookings = new TreeMap<>(); // start -> end, [start, end)

        boolean book(int start, int end) {
            Map.Entry<Integer, Integer> before = bookings.floorEntry(start);
            if (before != null && before.getValue() > start) return false;  // previous one runs into us
            Integer nextStart = bookings.ceilingKey(start);
            if (nextStart != null && nextStart < end) return false;         // we run into the next one
            bookings.put(start, end);
            return true;
        }
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        MyCalendar cal = new MyCalendar();
        check(true, cal.book(10, 20));
        check(false, cal.book(15, 25));   // overlaps [10, 20)
        check(true, cal.book(20, 30));    // touching the edge is fine
        check(false, cal.book(12, 13));   // fully inside
    }
}
```

**Complexity:** O(log n) per booking (with a plain list: O(n)).

**Edge cases:** touching intervals (`[10, 20)` then `[20, 30)`) are fine because `end` is exclusive; an interval fully inside an existing one.

:::tradeoff[TreeMap or PriorityQueue when you need the minimum]{level=senior}
- **`PriorityQueue`**: only knows the minimum, `peek` O(1), a contiguous array so cache friendly, allows duplicates. Removing an arbitrary element is O(n).
- **`TreeMap`/`TreeSet`**: knows the minimum, the maximum and "nearest to x"; removing any element is O(log n). In exchange every element is a node object, and `TreeSet` drops duplicates (count them with `TreeMap<K, Integer>`).

Examples: a job queue ordered by run time is a heap (`DelayQueue`); an order book that needs neighbouring prices is a `TreeMap`.
:::

## Exercises

### Exercise 1: Kth smallest element in a BST (similar to LeetCode 230)

**Problem:** given the root of a BST and a number k, return the kth smallest value (counting from 1).

::::deep[Solution to Exercise 1]
Inorder on a BST is sorted, so the kth node visited inorder is the answer. Use the iterative version so you can **stop early** instead of visiting the whole tree.

```java
import java.util.*;

public class Main {
    static class TreeNode {
        int val; TreeNode left, right;
        TreeNode(int val) { this.val = val; }
        TreeNode(int val, TreeNode left, TreeNode right) { this.val = val; this.left = left; this.right = right; }
    }

    static int kthSmallestBST(TreeNode root, int k) {
        Deque<TreeNode> stack = new ArrayDeque<>();
        TreeNode cur = root;
        while (cur != null || !stack.isEmpty()) {
            while (cur != null) { stack.push(cur); cur = cur.left; }
            cur = stack.pop();
            if (--k == 0) return cur.val;      // stop early, no need to visit the rest
            cur = cur.right;
        }
        throw new IllegalArgumentException("k is larger than the tree size");
    }

    //        4
    //      2   6
    //     1 3 5 7
    static TreeNode sample() {
        return new TreeNode(4, new TreeNode(2, new TreeNode(1), new TreeNode(3)),
                               new TreeNode(6, new TreeNode(5), new TreeNode(7)));
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        check(1, kthSmallestBST(sample(), 1));
        check(5, kthSmallestBST(sample(), 5));
        check(7, kthSmallestBST(sample(), 7));
    }
}
```

Complexity O(h + k). A common follow-up: "what if the tree changes constantly and k is queried constantly?" Store the subtree size in each node (an order-statistic tree); each query is then O(h).
::::

### Exercise 2: Last stone weight (similar to LeetCode 1046)

**Problem:** each turn, take the two heaviest stones `y ≥ x` and smash them: if equal, both are destroyed, otherwise one stone of weight `y - x` remains. Return the weight of the last stone, or 0 if none is left.

::::deep[Solution to Exercise 2]
"Repeatedly take the two largest elements" is a max-heap signal.

```java
import java.util.*;

public class Main {
    static int lastStoneWeight(int[] stones) {
        PriorityQueue<Integer> maxHeap = new PriorityQueue<>(Collections.reverseOrder());
        for (int s : stones) maxHeap.offer(s);
        while (maxHeap.size() > 1) {
            int y = maxHeap.poll(), x = maxHeap.poll();
            if (y != x) maxHeap.offer(y - x);
        }
        return maxHeap.isEmpty() ? 0 : maxHeap.peek();
    }

    static void check(Object expected, Object actual) {
        String e = String.valueOf(expected), a = String.valueOf(actual);
        System.out.println((e.equals(a) ? "OK    " : "FAIL  ") + "expected " + e + ", got " + a);
    }

    public static void main(String[] args) {
        check(1, lastStoneWeight(new int[]{2, 7, 4, 1, 8, 1}));
        check(0, lastStoneWeight(new int[]{3, 3}));
        check(5, lastStoneWeight(new int[]{5}));
    }
}
```

O(n log n) time, O(n) space. Edge cases: a single stone; two equal stones.
::::

::::deep[How I tested every solution]
Every solution in this post lives in one file, `TreesHeaps.java`, with a self-checking `main`, run with `java TreesHeaps.java` (JDK 21 runs a source file directly, no separate compile step). Result: `passed=52 failed=0`.

The main tests, on the full BST `4 / 2 6 / 1 3 5 7` and a skewed tree `1 → 2 → 3`:

- Traversal: inorder gives `1..7`, preorder gives `4, 2, 1, 3, 6, 5, 7`, an empty tree gives an empty list.
- Level order: `[[4], [2, 6], [1, 3, 5, 7]]`; the skewed tree gives three single-element levels.
- Diameter: 4 for the full tree, 0 for a single node, 4 for a tree whose longest path avoids the root.
- BST: a valid tree, an empty tree, a tree broken at a grandchild (the trap above), a duplicate, nodes holding `Integer.MAX_VALUE` and `MIN_VALUE`.
- LCA: two leaves under one parent, two leaves on opposite sides of the root, one node an ancestor of the other; the BST version gives `(5, 7) → 6`, `(1, 7) → 4`, `(2, 3) → 2`.
- Heaps: `kthLargest([3,2,1,5,6,4], 2) = 5`, with duplicates, `k = n`; top-K `[1,1,1,2,2,3], k = 2 → [1, 2]`; merge K with an empty array, all `null`s, one list.
- Median: steps 1 → 1.5 → 2, two `Integer.MAX_VALUE`s (overflow check), 2,000 random numbers against sorting.
- Calendar: overlap, touching edges, fully inside.
::::

## Remember

- Can write the "ask both children, combine" template and apply it to height, diameter and LCA.
- Can write inorder with a stack and level order with a queue.
- Can explain why validating a BST needs a `(low, high)` range.
- Know why top-K largest uses a **min**-heap of size K, and that it costs O(n log K).
- Know when to pick `TreeMap` over `PriorityQueue`.

## Interview questions

### Junior

:::interview[How do DFS and BFS on a tree differ, and what structure does each use?]{level=junior}
**DFS goes down one branch to a leaf before backtracking and uses a stack (or the call stack when recursive); BFS finishes each level first and uses a queue.**

- DFS uses O(height) memory and suits bottom-up problems such as height, diameter, root-to-leaf paths.
- BFS uses O(width) memory and suits level problems or "the node closest to the root": BFS meets it first.
:::

:::interview[Is Java's PriorityQueue a min-heap or a max-heap?]{level=junior}
**A min-heap by natural order by default: `poll()` returns the smallest element.**

For a max-heap pass `Comparator.reverseOrder()` (or `Collections.reverseOrder()`). For objects pass a comparator such as `Comparator.comparingInt(Task::priority)`. `PriorityQueue` is not thread-safe; for concurrency use `PriorityBlockingQueue`.
:::

### Mid

:::interview[Why does an inorder traversal of a BST come out sorted, and what is that good for?]{level=mid}
**Because inorder visits the whole left subtree (all smaller), then the node, then the right subtree (all larger), recursively at every level.**

Uses: validating a BST (the sequence must be strictly increasing), the kth smallest element (stop at step k), range scans, merging two BSTs by merging two sorted sequences.
:::

:::interview[Find the 100 largest numbers among 10 million. How do you do it and what does it cost?]{level=mid}
**One pass with a min-heap of size 100: O(n log K), roughly 10⁷ × log₂100 ≈ 7·10⁷ comparisons, and memory for only 100 elements.**

Sorting everything is O(n log n) and keeps 10 million numbers in RAM. If the data is a stream (a file, Kafka), a heap is the natural choice because n doesn't need to be known. If the data is already in a database, let `ORDER BY ... LIMIT 100` on an index do it.
:::

:::interview[Merging K sorted lists: compare a heap with merging one list at a time.]{level=mid}
**A heap gives O(N log k); merging the lists one by one into the result is O(N·k) because the merged part is walked again k times.**

Pairwise merging (halving like merge sort) also reaches O(N log k) without a heap. In practice this is the merge step of external sort and of LSM-style storage engines that merge many sorted files.
:::

### Senior

:::interview[Design a running median of a stream. What if the data doesn't fit in memory?]{level=senior}
**Two heaps (a max-heap for the lower half, a min-heap for the upper half, differing by at most one element): insert O(log n), read the median O(1).**

When you can't keep all the data:

- Values in a small domain (say latency 0 to 10,000 ms): count per bucket; the median is the bucket holding element n/2, memory independent of n.
- Approximate is fine: sketches such as t-digest or HDRHistogram give p50 and p99 with bounded error and merge across machines.
- Sliding window: heaps can't remove arbitrary elements quickly, so switch to two `TreeMap`s of counts.
:::

:::interview[When do you use a TreeMap instead of a HashMap plus sorting, and what does it cost?]{level=senior}
**When the data changes constantly and ordered queries (neighbours, ranges, min, max) are interleaved with the changes.**

- HashMap then sort on every query is O(n log n) per query; `TreeMap` keeps the order, O(log n) per operation.
- The cost: `get`/`put` are O(log n) instead of O(1) on average, each entry is a red-black tree node (extra pointers, a colour bit), and cache locality is worse.
- If you only sort once at the end (a report), HashMap then sort is cheaper.
:::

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

---

Self-compiled notes from official documentation and hands-on practice.
