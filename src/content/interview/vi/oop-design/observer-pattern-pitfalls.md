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

**Observer** cho publisher **báo thay đổi tới nhiều listener mà không cần biết họ là ai**. Bẫy nằm ở **lỗi, độ chậm và lifecycle listener**.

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

## 1. Publisher an toàn trông thế nào?

Giống loa phát thanh của phường: phát một lần, nhà nào bật đài thì nghe; một nhà hỏng đài không làm cả phường mất tin.

```java
private final List<PriceListener> listeners = new CopyOnWriteArrayList<>();
void publish(Price p) {
    for (var l : listeners) {
        try { l.onPrice(p); }
        catch (RuntimeException e) { log.warn("listener failed", e); }   // cô lập lỗi
    }
}
```

## 2. Checklist cho publisher?

- **Duyệt trên bản copy** (`CopyOnWriteArrayList`): listener tự huỷ đăng ký giữa chừng không gây lỗi.
- **Không giữ lock khi gọi listener**: listener gọi ngược vào publisher dễ deadlock.
- **Event immutable**, để listener không sửa lẫn nhau.
- **Không đăng ký `this` trong constructor**: lộ object chưa tạo xong.

## 3. Memory leak và thứ tự?

- **Leak**: publisher sống lâu giữ listener sống ngắn (theo màn hình, session) nên không được dọn. Cho `subscribe` trả về đối tượng `close()` được.
- **Chạy async mà giữ thứ tự**: dùng executor một thread, hoặc một hàng đợi riêng cho mỗi key; pool nhiều thread sẽ đảo thứ tự.

## Câu hỏi nối tiếp

- **Trong Spring nên dùng gì?** `ApplicationEventPublisher` + `@EventListener` thay vì tự viết.
- **Khác broker như Kafka?** Observer chạy trong một process; broker lưu bền, có retry, phục vụ nhiều service.
- **Bẫy:** "Observer tự nhiên là bất đồng bộ." Mặc định listener chạy ngay trên thread của publisher.
