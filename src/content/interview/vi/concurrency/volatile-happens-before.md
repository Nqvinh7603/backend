---
status: hidden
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
  wrong:
    - "`data` được ghi trước lần ghi `ready` và được đọc sau lần đọc `ready`, nên nó được bảo đảm theo dù không `volatile`."
    - "Bảo đảm này đến từ Java Memory Model, JVM phải giữ đúng trên mọi CPU. Nó không tuỳ vào phần cứng."
    - "Java không có luật hay kiểm tra runtime nào về thứ tự đọc field. Data race cũng không bao giờ ném lỗi."
---

## Trả lời ngắn

**`volatile`** bảo đảm **thấy giá trị mới và đúng thứ tự**, **không** làm `count++` nguyên tử. **Happens-before**: A happens-before B thì **mọi thứ A ghi, B đều thấy**.

```mermaid
flowchart TD
  A1["Thread A: data = 42"] --> A2["Thread A: ready = true<br/>ghi volatile"]
  A2 -->|"happens-before"| B1["Thread B đọc ready == true"]
  B1 --> B2["Thread B thấy data == 42"]
```

**3 ý phải nói:**

1. `count++` trên volatile vẫn race.
2. Quan hệ happens-before bắc cầu.
3. Publish object an toàn để không thấy object dở.

## 1. Tính bắc cầu giúp gì?

Giống gửi thư kèm giấy báo nhận: thấy giấy báo nhận (biến volatile) thì chắc chắn thư (dữ liệu ghi trước đó) đã tới.

```java
data = 42;            // field thường
ready = true;         // volatile write
// thread khác:
if (ready) print(data);   // chắc chắn in 42
```

## 2. Những quan hệ nào quan trọng?

- Ghi `volatile` happens-before lần đọc thấy giá trị đó.
- Nhả lock happens-before lần lấy lock sau.
- `Thread.start()` và `join()`; field `final` sau constructor.

## 3. Safe publication là gì?

Đưa object cho thread khác sao cho nó thấy object **đã khởi tạo xong**: qua static init, field `volatile` hoặc `final`, lock, hoặc concurrent collection. Thiếu thì có thể thấy field còn mặc định.

## Câu hỏi nối tiếp

- **Khi nào dùng `volatile`?** Cờ dừng, cấu hình đọc nhiều; một thread ghi, nhiều thread đọc.
- **Double-checked locking cần gì?** Field instance phải `volatile`.
- **Bẫy:** "Phải đánh dấu mọi field là `volatile`." Nhờ bắc cầu, field thường ghi trước volatile write cũng được thấy.
