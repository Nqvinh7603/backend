---
title: "Base case của đệ quy là gì, và vì sao code đệ quy có thể gây StackOverflowError trên production?"
level: junior
access: pro
order: 520
subtopic: algorithms
tags: [recursion, jvm, stack]
posts: [de-quy-va-tim-kiem-nhi-phan, bai-tap-de-quy-va-sap-xep]
related: [dynamic-programming-memoization-tabulation, tree-traversal-dfs-bfs-bst, big-o-complexity, java-stack-vs-heap-memory]
quiz:
  question: "Hàm đệ quy tính tổng một linked list 100.000 node, viết theo dạng tail call. Trên JVM điều gì dễ xảy ra?"
  options:
    - "Chạy ổn vì JVM tự tối ưu tail call thành vòng lặp"
    - "Chạy ổn vì đệ quy chỉ tốn heap, không tốn stack"
    - "`StackOverflowError`, vì Java không tối ưu tail call"
    - "`OutOfMemoryError` vì mỗi frame là một object trên heap"
  answer: 2
  why: "Mỗi lời gọi đệ quy thêm một frame trên thread stack, và Java không bỏ frame của tail call, nên độ sâu 100.000 dễ tràn stack. Sửa bằng vòng lặp, kèm `ArrayDeque` nếu cần stack tường minh."
  wrong:
    - "JVM không khử tail call: mỗi lời gọi vẫn thêm một frame, dù viết ở dạng tail call."
    - "Mỗi lời gọi method chiếm một frame trên thread stack, và stack có kích thước giới hạn."
    - "Frame nằm trên thread stack, không phải object trên heap. Stack đầy thì lỗi là `StackOverflowError`."
---

## Trả lời ngắn

**Base case** là **điều kiện dừng** của đệ quy; mỗi lời gọi phải tiến gần nó hơn. Thiếu base case, hoặc đệ quy **quá sâu**, thì JVM ném **`StackOverflowError`**.

```mermaid
flowchart TD
  C["Gọi f(n)"] --> B{"Base case?"}
  B -->|"Có"| R["Trả kết quả"]
  B -->|"Không"| N["Gọi f(n - 1)<br/>thêm một frame"]
  N -->|"tiến gần base case"| B
  N -->|"quá sâu"| S["StackOverflowError"]
```

**3 ý phải nói:**

1. Mỗi lời gọi tốn một frame trên stack.
2. Java không tối ưu tail call.
3. Dữ liệu lớn thì đổi sang vòng lặp.

## 1. Đệ quy tốn bao nhiêu bộ nhớ?

Giống chồng đĩa: mỗi lời gọi đặt thêm một đĩa (frame), chỉ khi trả kết quả mới nhấc ra. Chồng quá cao (thread stack thường ~512 KB–1 MB) thì đổ.

```java
int sum(Node n) { return n == null ? 0 : n.value + sum(n.next); }   // 100.000 node: tràn stack
```

## 2. Java có tối ưu tail call không?

Không. Kể cả khi lời gọi đệ quy nằm cuối hàm, JVM vẫn giữ frame, nên list 100.000 node vẫn dễ tràn stack.

## 3. Sửa thế nào?

Đổi sang vòng lặp; cần quay lui (duyệt cây, đồ thị) thì dùng `ArrayDeque` làm stack tự quản lý.

```java
int total = 0;
for (Node n = head; n != null; n = n.next) total += n.value;
```

## Câu hỏi nối tiếp

- **Vì sao test pass mà production sập?** Test dùng dữ liệu nhỏ; dữ liệu thật sâu hơn nhiều.
- **Tăng `-Xss` có được không?** Chỉ hoãn lỗi; dữ liệu không giới hạn thì vẫn phải bỏ đệ quy.
- **Bẫy:** "Viết dạng tail call thì Java tự đổi thành vòng lặp." Java không làm vậy.
