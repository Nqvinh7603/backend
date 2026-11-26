---
title: "DFS và BFS trên cây khác nhau thế nào, và vì sao duyệt inorder của BST ra dãy tăng?"
level: junior
access: free
order: 110
tags: [tree, dfs, bfs, bst]
posts: [cay-va-heap-cho-phong-van]
related: [graph-bfs-dfs-shortest-path, stack-queue-arraydeque, recursion-base-case-stack-overflow]
---

## Trả lời ngắn

DFS đi sâu hết một nhánh rồi mới quay lui, dùng stack (hoặc call stack khi đệ quy); BFS duyệt theo từng tầng, dùng queue. DFS có ba thứ tự preorder, inorder, postorder; BFS cho level-order. Với BST, mọi node bên trái nhỏ hơn và bên phải lớn hơn gốc, nên inorder (trái → gốc → phải) cho ra dãy tăng dần.

## Giải thích sâu

### So sánh

| | DFS | BFS |
|---|---|---|
| Cấu trúc | stack / đệ quy | queue |
| Bộ nhớ | O(h), h là chiều cao | O(w), w là bề rộng tầng lớn nhất |
| Hợp với | kiểm tra đường đi, serialize, tính chiều cao, xoá cây (postorder) | tầng gần nhất, khoảng cách nhỏ nhất, in theo tầng |

Cây cân bằng 1 triệu node: h ≈ 20, nhưng tầng cuối có ~500.000 node, nên BFS tốn bộ nhớ hơn hẳn. Cây lệch thì ngược lại: DFS đệ quy có thể tràn stack.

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

### Ứng dụng của inorder trên BST

- Kiểm tra cây có phải BST: inorder phải tăng nghiêm ngặt — chỉ cần nhớ phần tử trước đó, O(n) thời gian, O(h) bộ nhớ.
- Phần tử nhỏ thứ k: dừng ở phần tử thứ k khi duyệt inorder.
- Range query và duyệt theo thứ tự: chính là cách `TreeMap` trả về `keySet()` đã sắp xếp.

BST thường có thể lệch thành linked list (chèn dãy đã sắp), nên thư viện dùng cây tự cân bằng: `TreeMap` là cây đỏ-đen, bảo đảm h = O(log n).

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: in cây theo từng tầng trên từng dòng? BFS, mỗi vòng xử lý đúng `q.size()` phần tử.
- Ý ghi điểm: nêu bộ nhớ theo h và w, không chỉ nói "cả hai O(n)".
- **Hiểu lầm thường gặp:** kiểm tra BST chỉ cần so mỗi node với hai con trực tiếp. Phải so với toàn bộ khoảng (min, max) kế thừa từ tổ tiên, hoặc dùng inorder.
