---
title: "DFS và BFS trên cây khác nhau thế nào, và vì sao duyệt inorder của BST ra dãy tăng?"
level: junior
access: free
order: 540
subtopic: algorithms
tags: [tree, dfs, bfs, bst]
posts: [cay-va-heap-cho-phong-van]
related: [graph-bfs-dfs-shortest-path, stack-queue-arraydeque, recursion-base-case-stack-overflow]
quiz:
  question: "Chèn lần lượt 5, 3, 8, 1, 4 vào một BST rỗng rồi duyệt inorder (trái → gốc → phải). Thứ tự in ra là gì?"
  options:
    - "5, 3, 1, 4, 8"
    - "1, 3, 4, 5, 8"
    - "5, 3, 8, 1, 4"
    - "1, 4, 3, 8, 5"
  answer: 1
  why: "Mọi node bên trái nhỏ hơn và bên phải lớn hơn gốc, nên inorder của BST luôn ra dãy tăng. Các dãy còn lại lần lượt là preorder, BFS theo tầng và postorder."
---

## Trả lời ngắn

**DFS** đi hết một nhánh rồi quay lui, dùng **stack** (hoặc đệ quy); **BFS** đi **từng tầng**, dùng **queue**. Với **BST**, trái nhỏ hơn và phải lớn hơn gốc, nên **inorder (trái → gốc → phải) ra dãy tăng dần**.

```mermaid
flowchart TD
  T["Duyệt cây"] -->|"stack / đệ quy"| D["DFS: hết một nhánh<br/>bộ nhớ O(h)"]
  T -->|"queue"| B["BFS: từng tầng<br/>bộ nhớ O(w)"]
  D --> O["preorder, inorder,<br/>postorder"]
  O -->|"inorder trên BST"| S["Dãy tăng dần"]
  B --> V["Level-order"]
```

**3 ý phải nói:**

1. **DFS**: **stack**, đi sâu, bộ nhớ **O(h)**; **BFS**: **queue**, từng tầng, bộ nhớ **O(w)**.
2. **Inorder của BST** = **dãy tăng**, vì mọi node bên trái nhỏ hơn và bên phải lớn hơn gốc.
3. Thư viện dùng **cây tự cân bằng** để chiều cao h = **O(log n)**.

## 1. DFS và BFS khác nhau thế nào?

| Tiêu chí | DFS | BFS |
|---|---|---|
| Cấu trúc | stack / đệ quy | queue |
| Bộ nhớ | O(h), h là chiều cao | O(w), w là bề rộng tầng lớn nhất |
| Hợp với | kiểm tra đường đi, serialize, tính chiều cao, xoá cây (postorder) | tầng gần nhất, khoảng cách nhỏ nhất, in theo tầng |

Cây cân bằng 1 triệu node: h ≈ 20, nhưng tầng cuối ~500.000 node, nên **BFS tốn bộ nhớ hơn hẳn**. Cây lệch thì ngược lại: **DFS đệ quy có thể tràn stack**.

## 2. Ba thứ tự DFS là gì?

- **Preorder**: gốc → trái → phải (copy, serialize cây).
- **Inorder**: trái → gốc → phải (BST ra dãy tăng).
- **Postorder**: trái → phải → gốc (xoá cây, tính tổng con trước cha).

## 3. BFS viết thế nào?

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

In từng tầng trên từng dòng: mỗi vòng xử lý đúng `q.size()` phần tử.

## 4. Inorder trên BST dùng vào đâu?

- **Kiểm tra cây có phải BST**: inorder phải tăng nghiêm ngặt; chỉ cần nhớ phần tử trước, O(n) thời gian, O(h) bộ nhớ.
- **Phần tử nhỏ thứ k**: dừng ở phần tử thứ k khi duyệt.
- **Range query, duyệt theo thứ tự**: chính là cách `TreeMap` trả `keySet()` đã sắp.

BST thường có thể **lệch thành linked list** (chèn dãy đã sắp), nên thư viện dùng cây tự cân bằng: `TreeMap` là cây đỏ-đen, bảo đảm h = O(log n).

## Câu hỏi nối tiếp

- **Nói bộ nhớ thế nào cho ghi điểm?** Theo h và w, không chỉ "cả hai O(n)".
- **Cây lệch sâu thì DFS sao?** Chuyển sang vòng lặp với `ArrayDeque` để khỏi tràn stack.
- **Bẫy:** "Kiểm tra BST chỉ cần so mỗi node với hai con." Phải so với cả khoảng (min, max) kế thừa từ tổ tiên, hoặc dùng inorder.
