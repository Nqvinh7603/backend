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

Base case là điều kiện để đệ quy dừng, và mỗi lời gọi phải tiến gần nó hơn. Thiếu base case hoặc đệ quy quá sâu thì JVM ném `StackOverflowError`.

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

## 1. Log toàn một dòng `at Ledger.sum` lặp lại

Đó là dấu hiệu quen của `StackOverflowError`. Hàm dưới đây cộng giá trị một linked list, và nó có base case đàng hoàng, gặp `null` thì trả 0.

```java
int sum(Node n) { return n == null ? 0 : n.value + sum(n.next); }   // 100.000 node: tràn stack
```

Lỗi nằm ở độ sâu. Lời gọi đầu phải giữ frame của nó để chờ kết quả từ lời gọi thứ hai, lời gọi thứ hai lại chờ thứ ba. Tới node cuối thì có 100.000 frame cùng nằm trên stack. Thread stack thường khoảng 1 MB, chia ra mỗi frame được chừng 10 byte, không đủ chứa nổi địa chỉ trả về và biến cục bộ.

Test ít khi bắt được, vì dữ liệu test chỉ có vài node.

## 2. Viết thành tail call vẫn tràn

Có người sửa thành `sum(n.next, acc + n.value)` để lời gọi đệ quy nằm cuối hàm. Vài ngôn ngữ thấy vậy thì dùng lại frame cũ, còn JVM vẫn thêm frame mới mỗi lần gọi.

## 3. Đổi sang vòng lặp

Cộng một list thì chỉ cần một biến chạy:

```java
int total = 0;
for (Node n = head; n != null; n = n.next) total += n.value;
```

Duyệt cây hay đồ thị cần quay lui thì tự giữ một `ArrayDeque` làm stack. Nó nằm trên heap nên chứa được nhiều hơn hẳn. Cây cân bằng thì cứ đệ quy, một triệu node cũng chỉ sâu khoảng 20 tầng.

## Câu hỏi nối tiếp

- **Tăng `-Xss` có được không?** Chỉ đẩy lỗi ra xa hơn. Dữ liệu còn lớn lên thì vẫn phải bỏ đệ quy.
- **`catch (Exception e)` có bắt được không?** Không, `StackOverflowError` là `Error`.
- **Bẫy:** Có base case rồi vẫn tràn được. Trả lời xong phần điều kiện dừng thì nói luôn độ sâu tối đa của dữ liệu là bao nhiêu.
