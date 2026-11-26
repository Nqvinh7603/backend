---
title: "JVM chia bộ nhớ thành những vùng nào? Biến static nằm ở đâu?"
level: mid
access: free
order: 30
tags: [jvm-memory, heap, metaspace]
posts: [jvm-vung-nho-va-classloader]
related: [jvm-class-loading-parent-delegation, java-gc-reachability-generations-references, jvm-rss-vs-xmx-kubernetes-memory]
---

## Trả lời ngắn

Vùng dùng chung giữa các thread: **heap** (mọi object và mảng, do GC quản lý, giới hạn bởi `-Xmx`) và **metaspace** (metadata của class: cấu trúc, bytecode method, constant pool; nằm ở native memory từ Java 8). Vùng riêng mỗi thread: **JVM stack** (một frame cho mỗi lời gọi method, chứa biến local, operand stack), **PC register** (địa chỉ lệnh bytecode đang chạy) và **native method stack**. Biến static từ Java 8 nằm trong heap, gắn với object `Class` (mirror), còn metadata của class thì ở metaspace.

## Giải thích sâu

| Vùng | Phạm vi | Chứa | Lỗi khi đầy |
|---|---|---|---|
| Heap | chung | object, mảng, static field, string pool | `OutOfMemoryError: Java heap space` |
| Metaspace | chung | metadata class | `OutOfMemoryError: Metaspace` |
| Code cache | chung | mã máy do JIT biên dịch | JIT ngừng biên dịch, chậm đi |
| JVM stack | mỗi thread | frame: biến local, tham chiếu, operand stack | `StackOverflowError` |
| PC register | mỗi thread | địa chỉ lệnh hiện tại | — |

```java
class Counter {
    static int total;              // giá trị trong heap (cùng Class mirror)
    void inc() {
        int step = 1;              // biến local: trong frame trên stack
        Order o = new Order();     // tham chiếu o trên stack, object Order trên heap
    }
}
```

### Vì sao mỗi thread cần PC register riêng
Các thread chạy xen kẽ trên CPU; khi bị switch ra, thread phải nhớ đang ở lệnh bytecode nào để quay lại tiếp. PC lấy địa chỉ lệnh tiếp theo từ bytecode của method trong metaspace (hoặc trỏ vào mã máy khi đã JIT; khi chạy native method thì PC không xác định).

Lịch sử: trước Java 8, metadata class và static nằm ở PermGen (một phần heap cố định, hay gây `OutOfMemoryError: PermGen space`); Java 7 chuyển string pool và static sang heap, Java 8 thay PermGen bằng metaspace.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Stack size mặc định?" → `-Xss` thường 1 MB mỗi platform thread trên Linux x64; nhiều thread cũng tốn bộ nhớ ngoài heap.
- Ghi điểm: escape analysis có thể loại bỏ cấp phát heap (scalar replacement) cho object không thoát khỏi method.
- Nên đặt `-XX:MaxMetaspaceSize` để rò rỉ classloader lộ ra sớm, thay vì ăn dần native memory.
- **Hiểu lầm thường gặp:** "primitive luôn nằm trên stack". Field primitive của object nằm trong heap cùng object; chỉ biến local mới ở stack.
