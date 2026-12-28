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

Mọi thread dùng chung heap (object, mảng) và metaspace (thông tin về class). Mỗi thread có stack riêng chứa biến local. Biến static nằm trên heap từ Java 7.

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

## 1. Biến local, object và biến static nằm ở đâu

```java
static int total;          // giá trị trong heap (cùng object Class)
void inc() {
  int step = 1;            // biến local: trên stack
  Order o = new Order();   // tham chiếu o trên stack, object Order trên heap
}
```

Thread gọi `inc()` có thêm một frame trên stack, trong đó có `step` và `o`. Method xong thì frame biến mất, còn object `Order` ở lại heap chờ GC. Mười thread cùng gọi thì có mười `step` riêng nhưng chỉ một `total` chung, nên sửa `total` phải lo đồng bộ.

Bản mô tả class, gồm tên field và bytecode của method, nằm ở metaspace.

## 2. Thông báo lỗi ứng với từng vùng nhớ

| Lỗi trong log | Vùng | Hay do |
|---|---|---|
| `OutOfMemoryError: Java heap space` | heap | giữ quá nhiều object |
| `OutOfMemoryError: Metaspace` | metaspace | nạp class mãi không gỡ |
| `StackOverflowError` | stack của một thread | đệ quy không dừng |

## 3. Metaspace thay PermGen từ Java 8

Tới Java 6, metadata class và static field nằm chung trong PermGen, vùng có trần cố định nên hay báo `PermGen space`. Java 7 chuyển static và string pool sang heap. Java 8 bỏ hẳn PermGen, đưa metadata sang metaspace ở bộ nhớ native, ngoài heap. Script cũ còn cờ `-XX:MaxPermSize` thì xoá được rồi.

## Câu hỏi nối tiếp

- **Stack mỗi thread lớn bao nhiêu?** Thường 1 MB, chỉnh bằng `-Xss`. Phần này nằm ngoài heap, nên nhiều thread thì process phình ra.
- **Có nên giới hạn metaspace?** Nên, đặt `-XX:MaxMetaspaceSize` để rò class lộ ra sớm. Mặc định nó không có trần.
- **Bẫy:** Nhiều người trả lời primitive luôn ở stack. Field `int` của một object nằm trên heap cùng object đó, chỉ biến local mới ở stack.
