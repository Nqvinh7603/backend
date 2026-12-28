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

DFS đi hết một nhánh rồi quay lui, dùng stack. BFS đi từng tầng, dùng queue. Trên BST, duyệt inorder (trái, gốc, phải) ra dãy tăng.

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
3. Cây tự cân bằng giữ chiều cao O(log n).

## 1. Preorder, inorder, postorder và BFS

Chèn 5, 3, 8, 1, 4 vào BST rỗng. Số 5 làm gốc, 3 nằm bên trái, 8 bên phải, còn 1 và 4 là hai con của 3. Duyệt nó thì được:

| Kiểu duyệt | Đi thế nào | Kết quả |
|---|---|---|
| Preorder | gốc → trái → phải | 5, 3, 1, 4, 8 |
| Inorder | trái → gốc → phải | 1, 3, 4, 5, 8 |
| Postorder | trái → phải → gốc | 1, 4, 3, 8, 5 |
| BFS | từng tầng | 5, 3, 8, 1, 4 |

Chép cây thì dùng preorder, có gốc rồi mới gắn con. Xoá cây hay tính kích thước thì dùng postorder, con xong trước cha.

## 2. Vì sao inorder của BST ra dãy tăng

BST đặt mọi node nhỏ hơn sang trái, lớn hơn sang phải, cây con nào cũng vậy. Hàm này đi hết bên trái, tới gốc, rồi sang phải:

```java
void inorder(Node n, List<Integer> out) {
    if (n == null) return;
    inorder(n.left, out); out.add(n.value); inorder(n.right, out);
}
```

Tới lượt 5 thì 1, 3, 4 đã xong. Node nào cũng vậy nên cả dãy tăng.

## 3. BFS duyệt từng tầng bằng queue

Bỏ gốc vào `ArrayDeque`. Mỗi vòng lấy một node ở đầu ra, thêm hai con vào cuối. Con luôn đứng sau các node cùng tầng với cha nên ra đúng từng tầng.

Hàng đợi có lúc chứa cả một tầng, mà tầng cuối của cây đầy đủ chiếm khoảng nửa số node. DFS chỉ giữ một đường từ gốc xuống.

## Câu hỏi nối tiếp

- **Chèn dãy đã sắp vào BST thường thì sao?** Cây lệch một bên như linked list, tìm kiếm O(n).
- **`TreeMap` dùng cây gì?** Cây đỏ-đen, tự cân bằng khi chèn, xoá.
- **Bẫy:** Cây nhị phân bất kỳ duyệt inorder chưa chắc ra dãy tăng, phải là BST.
