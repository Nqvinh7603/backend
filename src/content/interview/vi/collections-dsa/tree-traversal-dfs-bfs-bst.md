---
title: "DFS và BFS trên cây khác nhau thế nào, và vì sao duyệt inorder của BST ra dãy tăng?"
level: junior
access: pro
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
  wrong:
    - "Đây là preorder (gốc → trái → phải): gốc 5 được in đầu tiên."
    - "Đây là duyệt theo tầng (BFS), ở cây này trùng luôn với thứ tự chèn."
    - "Đây là postorder (trái → phải → gốc): gốc 5 được in cuối cùng."
---

## Trả lời ngắn

**DFS** đi hết một nhánh rồi quay lui, dùng **stack**; **BFS** đi **từng tầng**, dùng **queue**. Với **BST**, duyệt **inorder** (trái → gốc → phải) ra **dãy tăng dần**.

```mermaid
flowchart TD
  T["Duyệt cây"] -->|"stack / đệ quy"| D["DFS: hết một nhánh<br/>bộ nhớ O(h)"]
  T -->|"queue"| B["BFS: từng tầng<br/>bộ nhớ O(w)"]
  D --> O["preorder, inorder,<br/>postorder"]
  O -->|"inorder trên BST"| S["Dãy tăng dần"]
  B --> V["Level-order"]
```

**3 ý phải nói:**

1. DFS tốn bộ nhớ theo chiều cao cây.
2. BFS tốn bộ nhớ theo bề rộng tầng.
3. Thư viện dùng cây tự cân bằng, cao O(log n).

## 1. Ba thứ tự DFS là gì?

Giống đọc mục lục sách: đọc tên chương rồi các mục con (preorder), hay đọc hết mục con rồi mới tới tên chương (postorder).

| Thứ tự | Đi | Dùng cho |
|---|---|---|
| Preorder | gốc → trái → phải | copy cây |
| Inorder | trái → gốc → phải | BST ra dãy tăng |
| Postorder | trái → phải → gốc | xoá cây, tính kích thước |

## 2. Vì sao inorder của BST ra dãy tăng?

Mọi node bên trái nhỏ hơn gốc, bên phải lớn hơn gốc. Chèn 5, 3, 8, 1, 4 rồi duyệt inorder được 1, 3, 4, 5, 8.

```java
void inorder(Node n, List<Integer> out) {
    if (n == null) return;
    inorder(n.left, out); out.add(n.value); inorder(n.right, out);
}
```

## 3. BFS viết thế nào?

Dùng `ArrayDeque`: lấy node ra, đưa con trái và phải vào cuối hàng, cứ thế đi hết từng tầng.

## Câu hỏi nối tiếp

- **Cây lệch thì sao?** Chèn dãy đã sắp vào BST thường thành như linked list, tìm kiếm O(n).
- **`TreeMap` dùng cây gì?** Cây đỏ-đen, tự cân bằng sau mỗi lần chèn, xoá.
- **Bẫy:** "Cây nào duyệt inorder cũng ra dãy tăng." Chỉ BST mới vậy.
