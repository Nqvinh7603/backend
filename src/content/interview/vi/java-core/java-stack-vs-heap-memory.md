---
title: "Stack và heap khác nhau thế nào? StackOverflowError và OutOfMemoryError xảy ra khi nào?"
level: junior
access: free
order: 120
subtopic: how-java-runs
tags: [memory, jvm]
posts: [java-co-ban-phan-2, bien-va-kieu-du-lieu-java]
related: [java-pass-by-value, java-primitive-types-and-default-values, inner-class-lambda-memory-leak, java-outofmemoryerror-types-memory-leak]
quiz:
  question: "Hàm đệ quy duyệt một danh sách liên kết 1 triệu node thì chết. Lỗi nào, sửa thế nào?"
  options:
    - "`OutOfMemoryError`; tăng `-Xmx`"
    - "`StackOverflowError`; tăng `-Xmx`"
    - "`OutOfMemoryError`; gọi `System.gc()` thường xuyên"
    - "`StackOverflowError`; đổi đệ quy sang vòng lặp"
  answer: 3
  why: "Mỗi lần gọi đệ quy thêm một frame vào stack của thread, quá sâu thì `StackOverflowError`. `-Xmx` chỉ chỉnh heap, không phải stack; cách sửa gốc là vòng lặp."
---

## Trả lời ngắn

**Mỗi thread có một stack riêng** chứa frame của method đang chạy, frame tự mất khi method kết thúc. **Heap dùng chung**, chứa mọi object và mảng, do **GC** dọn.

```mermaid
flowchart TD
  T1["Thread 1: stack frame<br/>biến o"] --> O["object Order trên heap"]
  T2["Thread 2: stack frame"] --> O
  O -->|"hết tham chiếu"| G["GC dọn"]
  T1 -->|"gọi quá sâu"| SO["StackOverflowError"]
  O -->|"heap đầy, còn tham chiếu"| OM["OutOfMemoryError"]
```

**3 ý phải nói:**

1. **Stack riêng mỗi thread**, chứa frame (biến cục bộ, tham số, địa chỉ trả về); frame **tự mất khi method return**.
2. **Heap dùng chung**, chứa mọi object và mảng, do **GC** dọn; field `int` của object cũng nằm trên heap cùng object.
3. **`StackOverflowError`**: chuỗi gọi quá sâu, đổi sang vòng lặp; **`OutOfMemoryError`**: heap đầy object **còn bị giữ tham chiếu** (cache không giới hạn).

## 1. Cái gì nằm ở đâu?

```java
void handle() {
    int count = 0;           // trong stack frame của handle
    Order o = new Order();   // biến o trong stack, object Order trên heap
    process(o);              // frame mới cho process, nhận bản copy tham chiếu
}
```

## 2. Stack và heap khác nhau thế nào?

| Tiêu chí | Stack | Heap |
|---|---|---|
| Phạm vi | riêng mỗi thread | dùng chung |
| Chứa | frame, biến cục bộ | object, mảng |
| Giải phóng | tự động khi return | GC |
| Kích thước | `-Xss`, mặc định 1 MB (Linux/x64) hoặc 2 MB (AArch64) | `-Xms`/`-Xmx` |
| Lỗi | `StackOverflowError` | `OutOfMemoryError` |

## 3. `StackOverflowError` xảy ra khi nào?

Khi **đệ quy không có điểm dừng** hoặc **quá sâu**. Java không tối ưu tail call (gọi đuôi), mỗi lần gọi thêm một frame.

- **Nên đổi sang vòng lặp** + `ArrayDeque` làm stack tường minh: duyệt linked list 1 triệu node, cây lệch, DFS đồ thị lớn.
- **Đệ quy vẫn ổn** khi độ sâu là log n: cây cân bằng, merge sort.

## 4. `OutOfMemoryError` thường do đâu?

Thường là **rò rỉ**: object không còn dùng nhưng vẫn bị giữ tham chiếu, ví dụ cache không giới hạn hay tải cả triệu dòng query vào bộ nhớ. Các loại OOM và cách lần leak trên production ở câu [Heap còn trống mà vẫn OutOfMemoryError](/interview/jvm/java-outofmemoryerror-types-memory-leak/).

## Câu hỏi nối tiếp

- **Virtual thread có stack ở đâu?** Trên heap, nhỏ và co giãn, nên tạo được hàng triệu.
- **Object có luôn nằm trên heap?** Về ngữ nghĩa là có; nhưng JIT có thể dùng escape analysis thay object không "thoát" khỏi method bằng các biến scalar, không cấp phát.
- **Bẫy:** "Primitive luôn nằm trên stack." Field `int` của object nằm trên heap cùng object đó.
