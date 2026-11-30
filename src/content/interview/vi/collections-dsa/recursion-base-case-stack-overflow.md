---
title: "Base case của đệ quy là gì, và vì sao code đệ quy có thể gây StackOverflowError trên production?"
level: junior
access: free
order: 520
subtopic: algorithms
tags: [recursion, jvm, stack]
posts: [de-quy-va-tim-kiem-nhi-phan, bai-tap-de-quy-va-sap-xep]
related: [dynamic-programming-memoization-tabulation, tree-traversal-dfs-bfs-bst, big-o-complexity, java-stack-vs-heap-memory]
---

## Trả lời ngắn

**Base case** là điều kiện dừng, trả kết quả trực tiếp mà không gọi đệ quy nữa; mỗi lời gọi phải **tiến gần hơn về nó**. Thiếu hoặc sai base case thì đệ quy không dừng và JVM ném **`StackOverflowError`** khi hết thread stack. Kể cả base case đúng, **đệ quy sâu theo kích thước dữ liệu** (list 100.000 phần tử, cây lệch) vẫn có thể tràn stack: với dữ liệu không giới hạn, **chuyển sang vòng lặp với stack tường minh**.

## 1. Đệ quy tốn bao nhiêu bộ nhớ?

Mỗi lời gọi chiếm **một stack frame** (tham số, biến cục bộ, địa chỉ trả về). Bộ nhớ phụ = **độ sâu tối đa** × kích thước frame, không phải tổng số lời gọi.

| Ví dụ | Số lời gọi | Độ sâu stack |
|---|---|---|
| Fibonacci đệ quy thuần | O(2ⁿ) | O(n) |
| Binary search đệ quy | O(log n) | O(log n) |
| Duyệt cây lệch | O(n) | O(n) |

## 2. Java có tối ưu tail call không?

**Không.** JVM không làm tail-call optimization, kể cả khi lời gọi đệ quy là lệnh cuối. Stack mặc định mỗi thread tuỳ nền tảng (`-Xss`; JDK 25: 1 MB trên Linux/x64, 2 MB trên Linux và macOS AArch64), tức vài nghìn tới vài chục nghìn frame tuỳ kích thước frame.

## 3. Vì sao test pass mà production sập?

- **Test dùng dữ liệu nhỏ**.
- **Production** gặp cây category sâu, chuỗi dài, hoặc **dữ liệu vòng** (cycle) khiến đệ quy không dừng.

## 4. Sửa thế nào?

```java
Deque<Node> stack = new ArrayDeque<>(List.of(root));   // đệ quy -> vòng lặp
Set<Node> seen = new HashSet<>();
while (!stack.isEmpty()) {
    Node n = stack.pop();
    if (!seen.add(n)) continue;      // chống cycle
    process(n);
    n.children().forEach(stack::push);
}
```

- **Giới hạn độ sâu** và trả lỗi rõ ràng.
- **Đẩy việc vào DB**: recursive CTE có giới hạn `depth`.

## Tóm tắt

- Base case = điểm dừng; mỗi lời gọi phải tiến gần nó.
- Bộ nhớ đệ quy = độ sâu × frame.
- Java không tối ưu tail call.
- Dữ liệu không giới hạn: vòng lặp + `ArrayDeque` + chống cycle.

## Câu hỏi nối tiếp

- **`catch (StackOverflowError)` rồi chạy tiếp được không?** Không. Đó là `Error`, trạng thái có thể dở dang (lock, object nửa khởi tạo); sửa thuật toán.
- **Tăng `-Xss` có giải quyết không?** Chỉ tạm thời, và nhân lên với hàng trăm thread.
- **Virtual thread có miễn nhiễm không?** Không, stack vẫn hữu hạn; đệ quy sâu vẫn tràn.
- **Bẫy:** "Viết dạng tail-recursive thì Java tự chuyển thành vòng lặp." Scala/Kotlin (`tailrec`) làm ở compiler, Java thì không.
