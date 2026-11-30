---
title: "volatile bảo đảm gì? Happens-before và safe publication là gì?"
level: senior
access: pro
order: 260
subtopic: shared-state
tags: [jmm, volatile, happens-before]
posts: [race-condition-volatile-deadlock]
related: [synchronized-how-it-works, java-cas-atomic-classes, java-race-condition, false-sharing-cache-coherence-volatile]
---

## Trả lời ngắn

**`volatile` bảo đảm visibility và thứ tự**: ghi vào biến volatile được mọi thread đọc sau đó nhìn thấy, và không bị sắp xếp lại qua nó. Nó **không bảo đảm nguyên tử** cho thao tác ghép như `count++`. **Happens-before** là quy tắc của Java Memory Model (JMM): A happens-before B thì **mọi thứ A ghi đều thấy được ở B**. Không có quan hệ đó, thread khác có thể thấy giá trị cũ hoặc object khởi tạo dở.

## 1. Những quan hệ happens-before nào quan trọng?

- **Cùng một thread**: theo thứ tự chương trình.
- **Monitor**: nhả monitor → lấy cùng monitor đó sau.
- **`volatile`**: ghi → đọc cùng biến đó sau.
- **Thread**: `Thread.start()` → mọi hành động trong thread mới; mọi hành động trong thread → `join()` trả về.
- **Concurrent collection, Future**: đặt vào `ConcurrentHashMap`/`BlockingQueue` → lấy ra; `Future` hoàn thành → `get()`.

## 2. Tính bắc cầu giúp gì?

Ghi field thường **trước** khi ghi volatile cũng được nhìn thấy:

```java
int data; volatile boolean ready;
// Thread A
data = 42; ready = true;
// Thread B
if (ready) assert data == 42;   // đúng nhờ happens-before
```

## 3. Khi nào dùng `volatile`?

- **Cờ dừng**: `while (!stop)`.
- **Một writer, nhiều reader**.
- **Double-checked locking**: field instance phải `volatile`, không thì thread khác thấy reference trước khi constructor chạy xong.

## 4. Safe publication là gì?

Chia sẻ object sang thread khác sao cho thread đó **thấy object đã khởi tạo đầy đủ**. Cách an toàn:
- khởi tạo trong **static initializer**;
- gán vào field **`volatile`** hoặc **`final`**;
- đưa qua **lock** hoặc **collection concurrent**.

**Field `final`** có bảo đảm riêng: sau khi constructor kết thúc, thread khác thấy đúng giá trị, **với điều kiện `this` không bị lộ trong constructor** (đăng ký listener, khởi động thread trong constructor).

## Tóm tắt

- `volatile` = visibility + thứ tự, không có nguyên tử.
- Happens-before quyết định ai thấy được gì.
- Bắc cầu: ghi trước volatile cũng được thấy.
- Safe publication: static init, `volatile`/`final`, lock, collection concurrent.

## Câu hỏi nối tiếp

- **Vì sao cần JMM khi x86 khá mạnh về thứ tự?** JIT cũng sắp xếp lại và cache giá trị vào thanh ghi; vòng `while (!stop)` không volatile có thể chạy mãi.
- **Cách đơn giản nhất để chia sẻ an toàn?** Object bất biến: mọi field `final`, không lộ `this`.
- **Bẫy:** "`volatile` thay được `synchronized`." Chỉ khi mỗi thao tác là một lần đọc hoặc ghi độc lập.
