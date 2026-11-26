---
title: "synchronized hoạt động thế nào và khoá vào đối tượng nào?"
level: junior
access: free
order: 30
tags: [synchronized, lock, monitor]
posts: [race-condition-volatile-deadlock, thread-va-concurrency-co-ban]
related: [java-race-condition, synchronized-vs-reentrantlock, volatile-happens-before]
---

## Trả lời ngắn

Mỗi object Java có một monitor; `synchronized` lấy monitor đó trước khi vào khối code và nhả khi ra (kể cả khi có exception). Nó cho hai thứ: loại trừ lẫn nhau (một thread một lúc) và visibility (thay đổi trước khi nhả lock được thread lấy lock sau nhìn thấy). Method thường khoá `this`, method static khoá đối tượng `Class`, block khoá object bạn truyền vào.

## Giải thích sâu

```java
class Counter {
  private final Object lock = new Object();
  private int n;
  synchronized void a() { n++; }          // khoá this
  static synchronized void b() { }        // khoá Counter.class
  void c() { synchronized (lock) { n++; } } // khoá lock
}
```

- Lock là **reentrant**: thread đang giữ monitor có thể vào lại method `synchronized` khác của cùng object.
- Method static và method thường dùng hai lock khác nhau, nên không loại trừ nhau.
- Nên khoá một `private final Object` thay vì `this` để code bên ngoài không thể vô tình khoá cùng object.
- Không khoá vào `String` literal, `Integer` hay object có thể bị thay (field không `final`).

**wait/notify** nằm ở `Object` vì chúng gắn với monitor của object. Phải gọi khi giữ monitor (không thì `IllegalMonitorStateException`) và luôn kiểm tra điều kiện trong vòng `while` vì có thể có spurious wakeup hoặc thread khác đã lấy mất điều kiện:

```java
synchronized (lock) {
  while (queue.isEmpty()) lock.wait();
  return queue.poll();
}
```

Trong code mới, thường dùng `BlockingQueue` hoặc `Condition` thay vì tự viết wait/notify.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "synchronized có chậm không?" → lock không tranh chấp rất rẻ; chi phí thật là khi nhiều thread tranh nhau (thread bị park, context switch).
- Java 21: virtual thread bị pin vào carrier khi block trong `synchronized`; JDK 24 (JEP 491) đã gỡ hạn chế này.
- **Hiểu lầm thường gặp:** `synchronized` chỉ giải quyết "hai thread cùng ghi". Nó còn bảo đảm visibility; đọc không lock có thể thấy giá trị cũ.
