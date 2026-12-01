---
title: "JVM chia bộ nhớ thành những vùng nào? Biến static nằm ở đâu?"
level: mid
access: free
order: 110
subtopic: jvm-internals
tags: [jvm-memory, heap, metaspace]
posts: [jvm-vung-nho-va-classloader]
related: [jvm-class-loading-parent-delegation, java-gc-reachability-generations-references, jvm-rss-vs-xmx-kubernetes-memory]
quiz:
  question: "Trên Java 17, `static List<User> cache = new ArrayList<>();`: biến static và list nằm ở đâu?"
  options:
    - "Trong PermGen, vùng dành cho static"
    - "Trong metaspace, cùng chỗ với metadata class"
    - "Cả hai trên heap; static field nằm cùng object `Class`"
    - "Trên stack của thread đã nạp class, vì static sống cùng thread"
  answer: 2
  why: "Từ Java 7 static field chuyển vào heap (cùng object `Class`); metaspace chỉ chứa metadata class. PermGen đã bị bỏ từ Java 8."
---

## Trả lời ngắn

**Vùng dùng chung**: **heap** (object, mảng, GC quản lý, giới hạn bởi `-Xmx`) và **metaspace** (metadata class, ở native memory từ Java 8). **Vùng riêng mỗi thread**: **JVM stack**, **PC register**, **native method stack**. **Biến static nằm trong heap** từ Java 7.

```mermaid
flowchart TD
  J["JVM process"] --> S["Dùng chung"]
  J --> T["Riêng mỗi thread"]
  S --> H["Heap: object, mảng,<br/>static field"]
  S --> M["Metaspace: metadata class<br/>native memory"]
  T --> K["JVM stack, PC register,<br/>native method stack"]
```

**3 ý phải nói:**

1. **Dùng chung**: heap, metaspace, code cache; **riêng mỗi thread**: stack, PC register, native method stack.
2. **Static field ở heap** (gắn với object `Class`); **metadata class ở metaspace**.
3. **PermGen** đã bị thay bằng **metaspace** từ Java 8.

## 1. Mỗi vùng chứa gì?

| Vùng | Phạm vi | Chứa | Lỗi khi đầy |
|---|---|---|---|
| Heap | chung | object, mảng, static field, string pool | `OutOfMemoryError: Java heap space` |
| Metaspace | chung | metadata class: cấu trúc, bytecode method, constant pool | `OutOfMemoryError: Metaspace` |
| Code cache | chung | mã máy do JIT biên dịch | JIT ngừng biên dịch, chậm đi |
| JVM stack | mỗi thread | frame: biến local, tham chiếu, operand stack | `StackOverflowError` |
| PC register | mỗi thread | địa chỉ lệnh hiện tại | không có |
| Native method stack | mỗi thread | frame của method native | `StackOverflowError` |

## 2. Một đoạn code nằm ở đâu?

```java
class Counter {
    static int total;            // giá trị trong heap (cùng object Class)
    void inc() {
        int step = 1;            // biến local: trong frame trên stack
        Order o = new Order();   // tham chiếu o trên stack, object Order trên heap
    }
}
```

## 3. Vì sao mỗi thread cần PC register riêng?

- Các thread **chạy xen kẽ** trên CPU.
- Bị switch ra thì phải **nhớ đang ở lệnh nào** để quay lại tiếp.
- PC lấy địa chỉ lệnh tiếp theo từ bytecode của method trong metaspace (hoặc trỏ vào mã máy khi đã JIT; khi chạy native method thì không xác định).

## 4. PermGen đi đâu rồi?

- **Đến Java 6**: metadata class, static và string pool ở **PermGen**, một phần heap kích thước cố định, hay gây `OutOfMemoryError: PermGen space`.
- **Java 7**: string pool và static chuyển sang heap.
- **Java 8**: PermGen bị thay bằng **metaspace** ở native memory.

## Câu hỏi nối tiếp

- **Stack size mặc định bao nhiêu?** `-Xss` thường 1 MB mỗi platform thread trên Linux x64; nhiều thread cũng tốn bộ nhớ ngoài heap.
- **Có nên giới hạn metaspace?** Nên đặt `-XX:MaxMetaspaceSize` để rò rỉ classloader lộ ra sớm, thay vì ăn dần native memory.
- **Object có luôn được cấp trên heap?** Escape analysis có thể bỏ cấp phát (scalar replacement) cho object không thoát khỏi method.
- **Bẫy:** "Primitive luôn nằm trên stack." Field primitive của object nằm trong heap cùng object; chỉ biến local mới ở stack.
