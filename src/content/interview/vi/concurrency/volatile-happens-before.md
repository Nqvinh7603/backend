---
title: "volatile bảo đảm gì? Happens-before và safe publication là gì?"
level: senior
access: pro
order: 260
subtopic: shared-state
tags: [jmm, volatile, happens-before]
posts: [race-condition-volatile-deadlock]
related: [synchronized-how-it-works, java-cas-atomic-classes, java-race-condition, false-sharing-cache-coherence-volatile]
quiz:
  question: "Thread A ghi `data = 42` (field thường) rồi ghi `volatile boolean ready = true`. Thread B đọc thấy `ready == true`, sau đó đọc `data`. B thấy gì?"
  options:
    - "Chắc chắn 42, nhờ happens-before bắc cầu qua biến volatile"
    - "Có thể là 0, vì `data` không được đánh dấu `volatile`"
    - "Có thể 0 hoặc 42, tuỳ CPU có cache coherence hay không"
    - "Lỗi runtime vì đọc field thường ngay sau field volatile"
  answer: 0
  why: "Mọi thứ ghi trước volatile write đều happens-before lần volatile read thấy giá trị đó, và quan hệ này bắc cầu, nên B thấy 42. Không cần đánh dấu mọi field là volatile."
---

## Trả lời ngắn

**`volatile` bảo đảm visibility và thứ tự**, **không bảo đảm nguyên tử** cho `count++`. **Happens-before** là quy tắc của JMM: A happens-before B thì **mọi thứ A ghi đều thấy được ở B**.

```mermaid
flowchart TD
  A1["Thread A: data = 42"] --> A2["Thread A: ready = true<br/>ghi volatile"]
  A2 -->|"happens-before"| B1["Thread B đọc ready == true"]
  B1 --> B2["Thread B thấy data == 42"]
```

**3 ý phải nói:**

1. **`volatile`** = **visibility + thứ tự**, **không nguyên tử**: `count++` trên biến volatile vẫn race.
2. **Happens-before** quyết định ai thấy được gì; nhờ **bắc cầu**, field thường ghi trước khi ghi volatile cũng được thấy.
3. **Safe publication**: static init, field `volatile`/`final`, lock, hoặc concurrent collection; thiếu thì thread khác có thể thấy **object khởi tạo dở**.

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

## Câu hỏi nối tiếp

- **Vì sao cần JMM khi x86 khá mạnh về thứ tự?** JIT cũng sắp xếp lại và cache giá trị vào thanh ghi; vòng `while (!stop)` không volatile có thể chạy mãi.
- **Cách đơn giản nhất để chia sẻ an toàn?** Object bất biến: mọi field `final`, không lộ `this`.
- **Bẫy:** "`volatile` thay được `synchronized`." Chỉ khi mỗi thao tác là một lần đọc hoặc ghi độc lập.
