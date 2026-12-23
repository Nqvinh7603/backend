---
title: "JVM chia bộ nhớ thành những vùng nào? Biến static nằm ở đâu?"
level: mid
access: free
order: 130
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
  wrong:
    - "PermGen đã bị bỏ từ Java 8, nên Java 17 không có vùng này."
    - "Metaspace chỉ giữ metadata của class, không giữ giá trị của static field."
    - "Stack giữ biến cục bộ của từng lần gọi method. Biến static sống cùng class, không theo thread nào."
---

## Trả lời ngắn

**Dùng chung**: **heap** (object, mảng) và **metaspace** (thông tin về class). **Riêng mỗi thread**: **stack** (biến local) và **PC register**. **Biến static nằm trong heap** từ Java 7.

```mermaid
flowchart TD
  J["JVM process"] --> S["Dùng chung"]
  J --> T["Riêng mỗi thread"]
  S --> H["Heap: object, mảng,<br/>static field"]
  S --> M["Metaspace: metadata class<br/>native memory"]
  T --> K["JVM stack, PC register,<br/>native method stack"]
```



**3 ý phải nói:**

1. Heap, metaspace dùng chung; stack riêng mỗi thread.
2. Static field ở heap, metadata class ở metaspace.
3. PermGen bị thay bằng metaspace từ Java 8.

## 1. Mỗi vùng chứa gì?

Giống một văn phòng: kho chung (heap) chứa hàng hoá, tủ hồ sơ (metaspace) chứa bản mô tả hàng, mỗi nhân viên có bàn riêng (stack) để giấy nháp.

| Vùng | Phạm vi | Chứa | Đầy thì |
|---|---|---|---|
| Heap | chung | object, mảng, static field | `OutOfMemoryError: Java heap space` |
| Metaspace | chung | metadata class | `OutOfMemoryError: Metaspace` |
| Stack | mỗi thread | biến local, tham chiếu | `StackOverflowError` |

## 2. Một đoạn code nằm ở đâu?

```java
static int total;          // giá trị trong heap (cùng object Class)
void inc() {
  int step = 1;            // biến local: trên stack
  Order o = new Order();   // tham chiếu o trên stack, object Order trên heap
}
```

## 3. PermGen đi đâu rồi?

- Đến Java 6: metadata class và static ở **PermGen**, cố định kích thước, hay báo `PermGen space`.
- Java 7: static và string pool chuyển vào heap.
- Java 8: PermGen bị thay bằng **metaspace**, nằm ở bộ nhớ ngoài heap (native memory).

## Câu hỏi nối tiếp

- **Stack mỗi thread lớn bao nhiêu?** `-Xss`, thường 1 MB; nhiều thread cũng tốn bộ nhớ ngoài heap.
- **Có nên giới hạn metaspace?** Nên đặt `-XX:MaxMetaspaceSize` để rò class lộ ra sớm.
- **Bẫy:** "Primitive luôn nằm trên stack." Field primitive của object nằm trong heap cùng object; chỉ biến local mới ở stack.
