---
title: "How do DFS and BFS on a tree differ, and why does an inorder traversal of a BST come out sorted?"
level: junior
access: pro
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
  wrong:
    - "This is preorder (root → left → right): the root 5 is printed first."
    - "This is level order (BFS), which in this tree also matches the insertion order."
    - "This is postorder (left → right → root): the root 5 is printed last."
---

## Short answer

DFS follows one branch to the end and backtracks, using a stack. BFS goes level by level, using a queue. On a BST, an inorder walk (left, root, right) comes out ascending.

```mermaid
flowchart TD
  T["Traverse a tree"] -->|"stack / recursion"| D["DFS: whole branch<br/>memory O(h)"]
  T -->|"queue"| B["BFS: level by level<br/>memory O(w)"]
  D --> O["preorder, inorder,<br/>postorder"]
  O -->|"inorder on a BST"| S["Ascending order"]
  B --> V["Level-order"]
```

**3 points to say:**

1. DFS memory grows with the tree height.
2. BFS memory grows with the level width.
3. Self-balancing trees keep the height at O(log n).

## 1. Preorder, inorder, postorder and BFS

Insert 5, 3, 8, 1, 4 into an empty BST. 5 becomes the root, 3 goes left, 8 goes right, and 1 and 4 end up as the children of 3. Here is that tree read four ways:

| Traversal | Visits | Result |
|---|---|---|
| Preorder | root → left → right | 5, 3, 1, 4, 8 |
| Inorder | left → root → right | 1, 3, 4, 5, 8 |
| Postorder | left → right → root | 1, 4, 3, 8, 5 |
| BFS | level by level | 5, 3, 8, 1, 4 |

To copy a tree use preorder, so the root exists before its children. To delete one or compute its size use postorder, so children finish first.

## 2. Why inorder on a BST is ascending

A BST puts every smaller node on the left and every larger one on the right, and each subtree follows the same rule. This method visits the left, then the root, then the right:

```java
void inorder(Node n, List<Integer> out) {
    if (n == null) return;
    inorder(n.left, out); out.add(n.value); inorder(n.right, out);
}
```

When 5 is added, 1, 3 and 4 are already out. That holds at every node, so the sequence ascends.

## 3. BFS goes level by level with a queue

Put the root in an `ArrayDeque`. Each round takes one node from the front and adds its children to the back. Children always line up behind the nodes on their parent's level, so the output goes level by level.

At some point the queue holds a whole level, and in a full tree the last level is about half of all nodes. DFS only keeps one path from the root down.

## Follow-up questions

- **What if you insert sorted data into a plain BST?** The tree leans to one side like a linked list and search becomes O(n).
- **Which tree does `TreeMap` use?** A red-black tree, rebalanced after each insert and delete.
- **Trap:** Inorder is ascending only on a BST, not on any binary tree.
