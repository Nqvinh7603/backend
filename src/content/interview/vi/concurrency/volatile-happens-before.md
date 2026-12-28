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

`volatile` bảo đảm đọc thấy giá trị mới và đúng thứ tự, nhưng không làm `count++` nguyên tử. A happens-before B nghĩa là những gì A đã ghi, B đều thấy.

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

## 1. Bỏ `volatile` ở `ready`, thread B có thể in ra 0

```java
data = 42;            // field thường
ready = true;         // volatile write
// thread khác:
if (ready) print(data);   // chắc chắn in 42
```

Khi `ready` là field thường, compiler và CPU được phép đảo hai lệnh ghi. B thấy `ready` đã `true` mà `data` vẫn là 0.

Có `volatile` thì lần ghi `ready` happens-before lần đọc thấy `true`. Lệnh `data = 42` đứng trước lần ghi đó, lệnh in đứng sau lần đọc đó, nối lại thì B chắc chắn thấy 42 dù `data` không `volatile`.

## 2. Những chỗ khác cũng có happens-before

- Nhả lock, rồi thread khác lấy đúng lock đó.
- Gọi `Thread.start()`, rồi code trong thread mới chạy.
- Thread chạy xong, rồi `join()` trả về.

## 3. Đưa object sang thread khác khi đã dựng xong

Gán `config = new Config()` vào một field thường thì thread khác có thể cầm được object mà field bên trong còn giá trị mặc định. Safe publication là đưa object qua một chỗ có happens-before: field `volatile`, static init, lock hoặc concurrent collection. Object chỉ có field `final` thì an toàn sẵn, miễn là constructor không để lộ `this`.

## Câu hỏi nối tiếp

- **Khi nào dùng `volatile`?** Cờ dừng hay cấu hình đọc nhiều, nơi một thread ghi và nhiều thread đọc.
- **Double-checked locking cần gì?** Field instance phải `volatile`, thiếu thì thread khác có thể nhận object dựng dở.
- **Bẫy:** Đặt `volatile` cho biến đếm rồi yên tâm là mất số. Hai thread cùng đọc 5, cùng ghi 6, đếm thiếu một; dùng `AtomicInteger`.
