---
title: "Stack và heap khác nhau thế nào? StackOverflowError và OutOfMemoryError xảy ra khi nào?"
level: junior
access: free
order: 120
subtopic: how-java-runs
tags: [memory, jvm]
posts: [java-co-ban-phan-2, bien-va-kieu-du-lieu-java]
related: [java-pass-by-value, java-primitive-types-and-default-values, inner-class-lambda-memory-leak]
---

## Trả lời ngắn

**Mỗi thread có một stack riêng** chứa frame của method đang chạy (biến cục bộ, tham số, địa chỉ trả về); frame tự mất khi method kết thúc. **Heap dùng chung**, chứa mọi object và mảng, do GC dọn. **`StackOverflowError`** khi chuỗi gọi quá sâu; **`OutOfMemoryError`** khi heap đầy object còn được tham chiếu.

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

Thường là **rò rỉ**:
- cache không giới hạn;
- `static` collection lớn dần;
- listener không huỷ đăng ký;
- tải một kết quả query triệu dòng vào bộ nhớ.

Production: bật `-XX:+HeapDumpOnOutOfMemoryError`, mở dump bằng Eclipse MAT, xem dominator tree.

## Tóm tắt

- Stack: riêng mỗi thread, frame tự giải phóng.
- Heap: dùng chung, object và mảng, GC dọn.
- `StackOverflowError`: đệ quy sâu; đổi sang vòng lặp.
- `OutOfMemoryError`: object còn bị giữ; heap dump + MAT.

## Câu hỏi nối tiếp

- **Còn những loại OOM nào?** `Metaspace`, `unable to create native thread`, `Direct buffer memory`.
- **Virtual thread có stack ở đâu?** Trên heap, nhỏ và co giãn, nên tạo được hàng triệu.
- **Object có luôn nằm trên heap?** Về ngữ nghĩa là có; nhưng JIT có thể dùng escape analysis thay object không "thoát" khỏi method bằng các biến scalar, không cấp phát.
- **Bẫy:** "Primitive luôn nằm trên stack." Field `int` của object nằm trên heap cùng object đó.
