---
title: "How do DFS and BFS on a tree differ, and why does an inorder traversal of a BST come out sorted?"
level: junior
access: free
order: 540
subtopic: algorithms
tags: [tree, dfs, bfs, bst]
posts: [cay-va-heap-cho-phong-van]
related: [graph-bfs-dfs-shortest-path, stack-queue-arraydeque, recursion-base-case-stack-overflow]
quiz:
  question: "Insert 5, 3, 8, 1, 4 in that order into an empty BST, then traverse it inorder (left → root → right). What is printed?"
  options:
    - "5, 3, 1, 4, 8"
    - "1, 3, 4, 5, 8"
    - "5, 3, 8, 1, 4"
    - "1, 4, 3, 8, 5"
  answer: 1
  why: "Every node on the left is smaller and every node on the right is larger than the root, so a BST's inorder is always ascending. The other sequences are preorder, level-order BFS and postorder."
---

## Short answer

**DFS** goes down one branch fully before backtracking, using a **stack** (or recursion); **BFS** goes **level by level**, using a **queue**. In a **BST**, left is smaller and right is larger than the root, so **inorder (left → root → right) yields ascending order**.

```mermaid
flowchart TD
  T["Traverse a tree"] -->|"stack / recursion"| D["DFS: whole branch<br/>memory O(h)"]
  T -->|"queue"| B["BFS: level by level<br/>memory O(w)"]
  D --> O["preorder, inorder,<br/>postorder"]
  O -->|"inorder on a BST"| S["Ascending order"]
  B --> V["Level-order"]
```

**3 points to say:**

1. **DFS**: **stack**, goes deep, memory **O(h)**; **BFS**: **queue**, level by level, memory **O(w)**.
2. **Inorder on a BST** = **ascending order**, since every left node is smaller and every right node larger than the root.
3. Libraries use **self-balancing trees** to keep height h = **O(log n)**.

## 1. How do DFS and BFS differ?

| Criterion | DFS | BFS |
|---|---|---|
| Structure | stack / recursion | queue |
| Memory | O(h), h = height | O(w), w = widest level |
| Good for | path checks, serialization, height, deleting a tree (postorder) | nearest level, shortest distance, printing by level |

A balanced tree of 1 million nodes: h ≈ 20, but the last level holds ~500,000 nodes, so **BFS uses far more memory**. In a skewed tree it's the reverse: **recursive DFS may overflow the stack**.

## 2. What are the three DFS orders?

- **Preorder**: root → left → right (copying, serializing a tree).
- **Inorder**: left → root → right (a BST comes out ascending).
- **Postorder**: left → right → root (deleting a tree, computing children before parents).

## 3. How do you write BFS?

```java
void bfs(Node root) {
    Deque<Node> q = new ArrayDeque<>();
    if (root != null) q.offer(root);
    while (!q.isEmpty()) {
        Node n = q.poll();
        visit(n);
        if (n.left != null) q.offer(n.left);
        if (n.right != null) q.offer(n.right);
    }
}
```

To print each level on its own line, process exactly `q.size()` elements per round.

## 4. What is inorder on a BST used for?

- **Validating a BST**: inorder must be strictly increasing; just remember the previous element, O(n) time, O(h) memory.
- **The k-th smallest element**: stop at the k-th element during traversal.
- **Range queries, ordered iteration**: exactly how `TreeMap` returns a sorted `keySet()`.

A plain BST can **degrade into a linked list** (inserting sorted data), so libraries use self-balancing trees: `TreeMap` is a red-black tree, guaranteeing h = O(log n).

## Follow-up questions

- **How do you state memory to stand out?** In terms of h and w, not just "both O(n)".
- **What about DFS on a deep skewed tree?** Switch to a loop with an `ArrayDeque` to avoid a stack overflow.
- **Trap:** "To validate a BST, compare each node with its two children." You must check the whole (min, max) range inherited from ancestors, or use inorder.
