---
title: "synchronized hoạt động thế nào và khoá vào đối tượng nào?"
level: junior
access: free
order: 220
subtopic: shared-state
tags: [synchronized, lock, monitor]
posts: [race-condition-volatile-deadlock, thread-va-concurrency-co-ban]
related: [java-race-condition, synchronized-vs-reentrantlock, volatile-happens-before]
---

## Trả lời ngắn

Mỗi object Java có một **monitor**; `synchronized` **lấy monitor** trước khi vào khối code và **nhả khi ra** (kể cả khi có exception). Nó cho hai thứ: **loại trừ lẫn nhau** (một thread một lúc) và **visibility** (thay đổi trước khi nhả lock được thread lấy lock sau nhìn thấy). **Method thường khoá `this`**, **method static khoá đối tượng `Class`**, **block khoá object bạn truyền vào**.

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

## Tóm tắt

- `synchronized` = loại trừ lẫn nhau + visibility.
- Method thường khoá `this`, static khoá `Class`, block khoá object chỉ định.
- Khoá vào `private final Object`.
- `wait` trong vòng `while`, khi đang giữ monitor.

## Câu hỏi nối tiếp

- **Exception trong khối thì lock có nhả không?** Có, monitor luôn được nhả khi ra khỏi khối.
- **Static và instance method có chặn nhau không?** Không, hai lock khác nhau.
- **Bẫy:** "`synchronized` chỉ giải quyết hai thread cùng ghi." Nó còn bảo đảm visibility; đọc không lock có thể thấy giá trị cũ.
