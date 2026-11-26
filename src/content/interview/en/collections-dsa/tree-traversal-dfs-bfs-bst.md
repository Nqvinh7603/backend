---
title: "How do DFS and BFS on a tree differ, and why does an inorder traversal of a BST come out sorted?"
level: junior
access: free
order: 110
tags: [tree, dfs, bfs, bst]
posts: [cay-va-heap-cho-phong-van]
related: [graph-bfs-dfs-shortest-path, stack-queue-arraydeque, recursion-base-case-stack-overflow]
---

## Short answer

DFS goes all the way down one branch before backtracking, using a stack (or the call stack when recursive); BFS visits level by level, using a queue. DFS has three orders — preorder, inorder, postorder; BFS gives level order. In a BST every node on the left is smaller and every node on the right is larger than the root, so inorder (left → root → right) yields ascending order.

## Deep dive

### Comparison

| | DFS | BFS |
|---|---|---|
| Structure | stack / recursion | queue |
| Memory | O(h), h = height | O(w), w = widest level |
| Good for | path checks, serialization, height, deleting a tree (postorder) | nearest level, minimum distance, printing by level |

A balanced tree with 1 million nodes has h ≈ 20, but its last level holds ~500,000 nodes, so BFS uses far more memory. A skewed tree is the reverse: recursive DFS may overflow the stack.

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

### What inorder on a BST is good for

- Validating a BST: inorder must be strictly increasing — just remember the previous element, O(n) time, O(h) memory.
- k-th smallest element: stop at the k-th element during inorder.
- Range queries and ordered iteration: exactly how `TreeMap` returns a sorted `keySet()`.

A plain BST can degenerate into a linked list (inserting sorted data), so libraries use self-balancing trees: `TreeMap` is a red-black tree, guaranteeing h = O(log n).

## Tips & follow-ups

- Follow-up: print the tree one level per line? BFS, processing exactly `q.size()` elements per round.
- Bonus point: state memory in terms of h and w, rather than saying "both are O(n)".
- **Common misconception:** validating a BST only needs comparing each node with its two direct children. You must check the whole (min, max) range inherited from ancestors, or use inorder.
