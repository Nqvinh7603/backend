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
  wrong:
    - "Đệ quy sâu làm đầy stack của thread, không phải heap, nên lỗi là `StackOverflowError` và `-Xmx` không giúp."
    - "Đúng tên lỗi, nhưng `-Xmx` chỉ chỉnh heap; kích thước stack là `-Xss`, và tăng nó cũng chỉ lùi giới hạn."
    - "Thứ cạn là stack chứ không phải heap, và GC không dọn được frame của các lời gọi đang chạy."
---

## Trả lời ngắn

**Mỗi thread có một stack riêng** chứa biến cục bộ của method đang chạy, tự xoá khi method kết thúc. **Heap dùng chung**, chứa mọi object, do **GC** (bộ dọn rác) dọn.

```mermaid
flowchart TD
  T1["Thread 1: stack frame<br/>biến o"] --> O["object Order trên heap"]
  T2["Thread 2: stack frame"] --> O
  O -->|"hết tham chiếu"| G["GC dọn"]
  T1 -->|"gọi quá sâu"| SO["StackOverflowError"]
  O -->|"heap đầy, còn tham chiếu"| OM["OutOfMemoryError"]
```

**3 ý phải nói:**

1. Biến cục bộ ở stack, object ở heap.
2. Đệ quy quá sâu: `StackOverflowError`.
3. Heap đầy object còn bị giữ: `OutOfMemoryError`.

## 1. Cái gì nằm ở đâu?

Stack như tờ nháp mỗi người tự cầm, xong việc thì vứt; heap như cái kho chung của cả nhóm.

```java
void handle() {
    int count = 0;          // trên stack
    Order o = new Order();  // biến o trên stack, object Order trên heap
}
```

## 2. Stack và heap khác nhau thế nào?

| | Stack | Heap |
|---|---|---|
| Phạm vi | riêng mỗi thread | dùng chung |
| Chứa | biến cục bộ, tham số | object, mảng |
| Dọn | tự động khi return | GC |
| Lỗi khi đầy | `StackOverflowError` | `OutOfMemoryError` |

## 3. Sửa hai lỗi này thế nào?

- **`StackOverflowError`**: đệ quy quá sâu (ví dụ duyệt 1 triệu node); đổi sang vòng lặp. Tăng `-Xmx` không giúp, vì đó là heap.
- **`OutOfMemoryError`**: thường do giữ object không cần nữa, như cache không giới hạn. Xem câu [Heap còn trống mà vẫn OutOfMemoryError](https://steelreed.com/interview/jvm/java-outofmemoryerror-types-memory-leak/).

## Câu hỏi nối tiếp

- **Có phải cấu trúc dữ liệu stack và heap không?** Stack thì cùng ý tưởng: method gọi sau, xong trước. Heap thì chỉ trùng tên, không liên quan tới cây heap của `PriorityQueue`.
- **Virtual thread để stack ở đâu?** Trên heap, nhỏ và co giãn, nên tạo được hàng triệu cái.
- **Đệ quy lúc nào vẫn ổn?** Khi độ sâu nhỏ, như cây cân bằng.
- **Bẫy:** "Primitive type luôn nằm trên stack." Field `int` của object nằm trên heap cùng object đó.
