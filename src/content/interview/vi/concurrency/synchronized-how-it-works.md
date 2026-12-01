---
title: "synchronized hoạt động thế nào và khoá vào đối tượng nào?"
level: junior
access: free
order: 220
subtopic: shared-state
tags: [synchronized, lock, monitor]
posts: [race-condition-volatile-deadlock, thread-va-concurrency-co-ban]
related: [java-race-condition, synchronized-vs-reentrantlock, volatile-happens-before]
quiz:
  question: "Class có `synchronized void a()` và `static synchronized void b()`. Thread 1 đang ở trong `a()`, thread 2 gọi `b()`. Thread 2 có bị chặn không?"
  options:
    - "Không: `a()` khoá `this`, `b()` khoá object `Class`, hai lock khác nhau"
    - "Có: mọi method `synchronized` của một class dùng chung một lock"
    - "Có: method static luôn chờ mọi method instance chạy xong"
    - "Có, nhưng chỉ khi hai thread chạy trên cùng một core"
  answer: 0
  why: "Method instance khoá `this`, method static khoá object `Class`; hai monitor khác nhau nên không chặn nhau. Đây cũng là bẫy khi cả hai cùng sửa một field static."
---

## Trả lời ngắn

Mỗi object Java có một **monitor**; `synchronized` **lấy monitor** khi vào khối code và **nhả khi ra**, kể cả khi có exception. Nó cho **loại trừ lẫn nhau** và **visibility**.

```mermaid
flowchart TD
  T["Thread vào synchronized"] --> M{"Monitor rảnh?"}
  M -->|"không"| B["BLOCKED, chờ"]
  B --> M
  M -->|"có"| R["Lấy monitor, chạy code"]
  R -->|"ra hoặc exception"| U["Nhả monitor<br/>thread sau thấy thay đổi"]
```

**3 ý phải nói:**

1. `synchronized` = **loại trừ lẫn nhau** (một thread một lúc) + **visibility** (thay đổi trước khi nhả lock được thread lấy lock sau nhìn thấy).
2. **Method thường khoá `this`**, **method static khoá `Class`**, **block khoá object truyền vào**; nên khoá vào `private final Object`.
3. **`wait`** chỉ gọi khi đang giữ monitor và luôn trong vòng **`while`** để kiểm tra lại điều kiện.

## 1. Mỗi kiểu khoá vào đâu?

```java
class Counter {
    private final Object lock = new Object();
    private int n;
    synchronized void a() { n++; }                 // khoá this
    static synchronized void b() { }               // khoá Counter.class
    void c() { synchronized (lock) { n++; } }      // khoá lock
}
```

Method static và method thường dùng **hai lock khác nhau**, nên không loại trừ nhau.

## 2. Nên khoá vào object nào?

- **`private final Object`**: code bên ngoài không thể vô tình khoá cùng object.
- **Không khoá** `String` literal, `Integer` (được dùng chung qua pool/cache) hay field không `final` (có thể bị thay).
- **Reentrant** (vào lại được): thread đang giữ monitor vào lại method `synchronized` khác của cùng object được.

## 3. `wait`/`notify` dùng thế nào?

Chúng nằm ở `Object` vì **gắn với monitor của object**.
- Phải gọi **khi đang giữ monitor**, không thì `IllegalMonitorStateException`.
- Luôn kiểm tra điều kiện trong **vòng `while`**: có thể có spurious wakeup (thức dậy không lý do) hoặc thread khác đã lấy mất điều kiện.

```java
synchronized (lock) {
    while (queue.isEmpty()) lock.wait();
    return queue.poll();
}
```

Code mới thường dùng `BlockingQueue` hoặc `Condition` thay vì tự viết.

## 4. `synchronized` có chậm không?

- **Không tranh chấp**: rất rẻ.
- **Tranh chấp cao**: thread bị park, context switch; đó mới là chi phí thật.
- **Virtual thread**: Java 21 bị pin (ghim) vào carrier khi block trong `synchronized`; JDK 24 ([JEP 491](https://openjdk.org/jeps/491)) đã gỡ hạn chế này.

## Câu hỏi nối tiếp

- **Exception trong khối thì lock có nhả không?** Có, monitor luôn được nhả khi ra khỏi khối.
- **Static và instance method có chặn nhau không?** Không, hai lock khác nhau.
- **Bẫy:** "`synchronized` chỉ giải quyết hai thread cùng ghi." Nó còn bảo đảm visibility; đọc không lock có thể thấy giá trị cũ.
