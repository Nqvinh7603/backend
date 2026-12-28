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
  question: "Hàm đệ quy duyệt một danh sách liên kết 1 triệu node thì dừng vì lỗi. Lỗi nào, sửa thế nào?"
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

Mỗi thread có stack riêng chứa biến cục bộ, method xong là tự xoá. Heap dùng chung, chứa object, do bộ dọn rác (GC) dọn.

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

## 1. Biến cục bộ ở stack, object ở heap

Khi `handle()` được gọi, thread xếp thêm một frame lên stack, có chỗ cho `count` và `o`. `new Order()` thì xin chỗ trên heap, còn `o` giữ địa chỉ của object vừa tạo.

```java
void handle() {
    int count = 0;          // trên stack
    Order o = new Order();  // biến o trên stack, object Order trên heap
}
```

Method return là frame mất, `count` và `o` mất theo. Object `Order` nằm lại tới khi không ai trỏ tới nữa và GC dọn. Thread khác có địa chỉ đó cũng sửa được object.

## 2. Đệ quy quá sâu gây `StackOverflowError`

Duyệt 1 triệu node bằng đệ quy thì lời gọi trước chưa return, frame của nó vẫn nằm đó. Stack mặc định thường chỉ khoảng 1 MB, chưa hết danh sách đã `StackOverflowError`. Đổi sang vòng lặp thì một frame là đủ.

Tăng `-Xmx` không giúp vì nó chỉnh heap. Cỡ stack là `-Xss`, tăng cũng chỉ lùi giới hạn.

## 3. Cache không giới hạn gây `OutOfMemoryError`

Một `static Map` làm cache không giới hạn sẽ giữ mọi thứ từng bỏ vào. GC thấy object còn được trỏ tới nên không dọn, heap đầy dần rồi `OutOfMemoryError`. Hãy giới hạn số phần tử hoặc đặt hạn. Xem thêm [Heap còn trống mà vẫn OutOfMemoryError](https://steelreed.com/interview/jvm/java-outofmemoryerror-types-memory-leak/).

## Câu hỏi nối tiếp

- **Có phải cấu trúc dữ liệu stack và heap không?** Stack thì cùng ý tưởng: method gọi sau, xong trước. Heap chỉ trùng tên với cây heap của `PriorityQueue`.
- **Virtual thread để stack ở đâu?** Trên heap, nhỏ và co giãn, nên tạo được hàng triệu cái.
- **Đệ quy lúc nào vẫn ổn?** Khi độ sâu nhỏ, như cây cân bằng.
- **Bẫy:** Primitive không phải lúc nào cũng ở stack. `Order` có field `int total` thì số đó nằm trên heap, ngay trong object.
