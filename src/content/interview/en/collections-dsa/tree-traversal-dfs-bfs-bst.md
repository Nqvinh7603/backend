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

**DFS** goes down one branch then backtracks, using a **stack**; **BFS** goes **level by level**, using a **queue**. For a **BST**, an **inorder** walk (left → root → right) gives an **ascending sequence**.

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
3. Libraries use self-balancing trees, height O(log n).

## 1. What are the three DFS orders?

Like reading a book's table of contents: the chapter title then its sections (preorder), or all the sections before the chapter title (postorder).

| Order | Visits | Used for |
|---|---|---|
| Preorder | root → left → right | copying a tree |
| Inorder | left → root → right | BST gives ascending order |
| Postorder | left → right → root | deleting a tree, computing size |

## 2. Why is a BST's inorder ascending?

Every node on the left is smaller than the root, every node on the right larger. Insert 5, 3, 8, 1, 4 and the inorder walk gives 1, 3, 4, 5, 8.

```java
void inorder(Node n, List<Integer> out) {
    if (n == null) return;
    inorder(n.left, out); out.add(n.value); inorder(n.right, out);
}
```

## 3. How do you write BFS?

Use an `ArrayDeque`: take a node out, add its left and right children to the back, and so on level by level.

## Follow-up questions

- **What about a skewed tree?** Inserting sorted data into a BST often makes it like a linked list, search O(n).
- **Which tree does `TreeMap` use?** A red-black tree, rebalanced after each insert and delete.
- **Trap:** "Any tree walked inorder gives ascending order." Only a BST does.
