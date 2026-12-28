---
title: "Observer pattern giải quyết vấn đề gì? Viết publisher cần tránh những bẫy nào?"
level: mid
access: pro
order: 560
subtopic: behavioral-patterns
tags: [observer, behavioral-pattern, concurrency]
posts: [observer-pattern-va-spring-event]
related: [spring-eventlistener-vs-transactional, java-object-initialization-order]
quiz:
  question: "Publisher tự viết gọi lần lượt 5 listener; listener thứ hai ném exception. Cách xử lý đúng là gì?"
  options:
    - "Để exception lan ra, publisher dừng lại là đúng"
    - "Giữ lock trong lúc gọi listener để danh sách không bị sửa"
    - "Bắt lỗi riêng từng listener, log, rồi gọi tiếp các listener còn lại"
    - "Huỷ đăng ký mọi listener sau lỗi đầu tiên"
  answer: 2
  why: "Phải cô lập lỗi từng listener để một listener hỏng không chặn các phản ứng khác. Gọi callback khi giữ lock là bẫy riêng (dễ deadlock); duyệt trên bản copy của danh sách mới đúng."
  wrong:
    - "Publisher dừng thì ba listener phía sau không nhận được event, dù chúng không liên quan tới lỗi."
    - "Lock không xử lý được exception, và gọi callback khi đang giữ lock dễ gây deadlock. Duyệt trên bản copy của danh sách là đủ."
    - "Một listener lỗi một lần không phải lý do cắt cả bốn listener còn lại khỏi mọi event về sau."
---

## Trả lời ngắn

Publisher báo thay đổi cho nhiều listener mà không cần biết họ là ai. Tự viết thì phải lo listener ném lỗi, chạy chậm hoặc quên huỷ đăng ký.

```mermaid
flowchart TD
  P["Publisher"] -->|"duyệt bản copy,<br/>không giữ lock"| A["Listener A"]
  P --> B["Listener B ném lỗi:<br/>bắt, log, đi tiếp"]
  P --> C["Listener chậm:<br/>chạy async"]
  A -->|"quên huỷ đăng ký"| X["Memory leak"]
```

**3 ý phải nói:**

1. Một listener lỗi không được chặn listener khác.
2. Không gọi listener khi đang giữ lock.
3. Listener sống ngắn phải huỷ đăng ký.

## 1. Cô lập lỗi của từng listener

Giá vừa đổi, publisher gọi lần lượt năm listener. Không có `try/catch` thì lỗi ở listener thứ hai cắt ngang vòng lặp, ba listener còn lại vẫn giữ giá cũ. Bọc riêng từng lần gọi:

```java
private final List<PriceListener> listeners = new CopyOnWriteArrayList<>();
void publish(Price p) {
    for (var l : listeners) {
        try { l.onPrice(p); }
        catch (RuntimeException e) { log.warn("listener failed", e); }   // cô lập lỗi
    }
}
```

`CopyOnWriteArrayList` cho vòng lặp chạy trên một bản chụp của danh sách. Listener huỷ đăng ký giữa chừng không gây `ConcurrentModificationException`.

## 2. Không gọi listener khi đang giữ lock

Listener có thể đợi một thread khác, mà thread kia lại đang cần đúng lock bạn giữ, thế là cả hai chờ nhau mãi (deadlock). Lấy bản copy xong thì nhả lock rồi mới gọi.

Event nên immutable, để listener chạy trước không sửa dữ liệu của listener chạy sau. Cũng đừng đăng ký `this` ngay trong constructor, vì event có thể tới khi object chưa dựng xong.

## 3. Huỷ đăng ký listener để tránh memory leak

Publisher tồn tại suốt thời gian app chạy và vẫn trỏ tới listener của từng session cũ, nên GC không dọn được. Cho `subscribe` trả về một đối tượng có `close()`, hết session thì gọi.

Listener chậm thì đẩy sang executor. Pool nhiều thread có thể làm event tới sai thứ tự; cần đúng thứ tự thì dùng executor một thread, hoặc mỗi key một hàng đợi.

## Câu hỏi nối tiếp

- **Trong Spring nên dùng gì?** `ApplicationEventPublisher` + `@EventListener` thay vì tự viết.
- **Khác broker như Kafka?** Observer chạy trong một process; broker lưu bền, đọc lại được, phục vụ nhiều service.
- **Bẫy:** Mặc định listener chạy ngay trên thread của publisher. Tưởng nó bất đồng bộ thì một listener mất 2 giây sẽ giữ request thêm 2 giây.
