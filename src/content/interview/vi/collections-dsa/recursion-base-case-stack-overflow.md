---
title: "Base case của đệ quy là gì, và vì sao code đệ quy có thể gây StackOverflowError trên production?"
level: junior
access: free
order: 70
tags: [recursion, jvm, stack]
posts: [de-quy-va-tim-kiem-nhi-phan, bai-tap-de-quy-va-sap-xep]
related: [dynamic-programming-memoization-tabulation, tree-traversal-dfs-bfs-bst, big-o-complexity]
---

## Trả lời ngắn

Base case là điều kiện dừng trả kết quả trực tiếp, không gọi đệ quy nữa; mỗi lời gọi đệ quy phải tiến gần hơn về nó. Thiếu hoặc sai base case thì đệ quy không dừng và JVM ném `StackOverflowError` khi hết thread stack. Ngay cả khi base case đúng, đệ quy sâu theo kích thước dữ liệu (list 100.000 phần tử, cây lệch) vẫn có thể tràn stack, nên với dữ liệu không giới hạn hãy chuyển sang vòng lặp với stack tường minh.

## Giải thích sâu

### Space complexity của đệ quy

Mỗi lời gọi chiếm một stack frame (tham số, biến cục bộ, địa chỉ trả về). Bộ nhớ phụ = **độ sâu tối đa** × kích thước frame, không phải tổng số lời gọi. Fibonacci đệ quy thuần gọi O(2ⁿ) lần nhưng chỉ sâu O(n); binary search đệ quy sâu O(log n); duyệt cây lệch sâu O(n).

### Java không tối ưu tail call

JVM không làm tail-call optimization, kể cả khi lời gọi đệ quy là lệnh cuối cùng. Stack mặc định mỗi thread tuỳ nền tảng (`-Xss`; JDK 25: 1 MB trên Linux/x64, 2 MB trên Linux và macOS AArch64), tương đương vài nghìn đến vài chục nghìn frame tuỳ kích thước frame.

### Test pass nhưng production sập

Test thường dùng dữ liệu nhỏ; production gặp cây category sâu, chuỗi dài, dữ liệu vòng (cycle) khiến đệ quy không dừng. Cách xử lý:

```java
// đệ quy -> vòng lặp với Deque
Deque<Node> stack = new ArrayDeque<>(List.of(root));
Set<Node> seen = new HashSet<>();
while (!stack.isEmpty()) {
    Node n = stack.pop();
    if (!seen.add(n)) continue;      // chống cycle
    process(n);
    n.children().forEach(stack::push);
}
```

Ngoài ra: giới hạn độ sâu và trả lỗi rõ ràng, hoặc chuyển việc vào DB (recursive CTE có `depth` limit).

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: có nên `catch (StackOverflowError)` rồi chạy tiếp? Không. Đó là `Error`, trạng thái có thể dở dang (lock, object nửa khởi tạo); sửa thuật toán thay vì bắt lỗi.
- Tăng `-Xss` chỉ là giải pháp tạm, nhân lên với hàng trăm thread.
- Ý ghi điểm: nhắc virtual thread cũng có stack hữu hạn, đệ quy sâu vẫn tràn.
- **Hiểu lầm thường gặp:** viết dạng tail-recursive thì Java tự chuyển thành vòng lặp. Scala/Kotlin (`tailrec`) làm được ở compiler, Java thì không.
