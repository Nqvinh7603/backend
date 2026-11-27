---
title: "Stack và heap khác nhau thế nào? StackOverflowError và OutOfMemoryError xảy ra khi nào?"
level: mid
access: free
order: 210
tags: [memory, jvm]
posts: [java-co-ban-phan-2, bien-va-kieu-du-lieu-java]
related: [java-pass-by-value, java-primitive-types-and-default-values, inner-class-lambda-memory-leak]
---

## Trả lời ngắn

Mỗi thread có một stack riêng chứa các frame của method đang chạy: biến cục bộ (primitive và tham chiếu), tham số, địa chỉ trả về; frame tự giải phóng khi method kết thúc. Heap dùng chung cho mọi thread, chứa mọi object và mảng, do GC dọn. `StackOverflowError` khi chuỗi gọi quá sâu (thường là đệ quy không có điểm dừng hoặc quá sâu); `OutOfMemoryError: Java heap space` khi heap đầy object còn được tham chiếu mà GC không dọn được.

## Giải thích sâu

```java
void handle() {
    int count = 0;                  // trong stack frame của handle
    Order o = new Order();          // biến o trong stack, object Order trên heap
    process(o);                     // frame mới cho process, nhận bản copy tham chiếu
}
```

| | Stack | Heap |
|---|---|---|
| Phạm vi | riêng mỗi thread | dùng chung |
| Chứa | frame, biến cục bộ | object, mảng |
| Giải phóng | tự động khi return | GC |
| Kích thước | `-Xss`, mặc định 1 MB (Linux/x64) hoặc 2 MB (AArch64) | `-Xms`/`-Xmx` |
| Lỗi | `StackOverflowError` | `OutOfMemoryError` |

JIT có thể tối ưu bằng escape analysis: object không "thoát" khỏi method có thể được thay bằng các biến scalar, không cấp phát trên heap. Nên mô tả "object nằm trên heap" là mô hình ngữ nghĩa, không phải đảm bảo vật lý.

### Đệ quy hay vòng lặp

Java không tối ưu tail call, mỗi lần gọi đệ quy thêm một frame. Đệ quy sâu theo kích thước dữ liệu (duyệt linked list 1 triệu node, cây lệch, DFS đồ thị lớn) nên chuyển sang vòng lặp với `ArrayDeque` làm stack tường minh. Đệ quy vẫn ổn khi độ sâu là log n (cây cân bằng, merge sort).

OOM thường do rò rỉ: cache không giới hạn, `static` collection lớn dần, listener không huỷ đăng ký, hoặc tải một kết quả query triệu dòng vào bộ nhớ.

## Mẹo trả lời / Câu hỏi nối tiếp

- Khi OOM ở production: bật `-XX:+HeapDumpOnOutOfMemoryError`, phân tích bằng Eclipse MAT tìm dominator tree.
- Biết thêm các loại OOM khác: `Metaspace`, `unable to create native thread`, `Direct buffer memory`.
- Virtual thread (Java 21) có stack nằm trên heap, nhỏ và co giãn, nên tạo được hàng triệu.
- **Hiểu lầm thường gặp:** "Primitive luôn nằm trên stack". Field `int` của object nằm trên heap cùng object đó.
