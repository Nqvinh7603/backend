---
title: "@EventListener và @TransactionalEventListener khác nhau thế nào? Khi nào dùng Kafka thay Spring event?"
level: mid
access: pro_only
order: 460
subtopic: aop-proxy
tier: extended
tags: [spring, events, transaction, kafka]
posts: [observer-pattern-va-spring-event]
related: [observer-pattern-pitfalls, ddd-bounded-context-integration]
quiz:
  question: "Trong `placeOrder()` có `@Transactional`, bạn publish một event; listener gửi email. Sau đó transaction rollback. Listener nào đã gửi email?"
  options:
    - "`@TransactionalEventListener` mặc định, vì nó chạy ngay khi publish"
    - "Không cái nào: Spring huỷ event khi transaction rollback"
    - "Cả hai, vì event đã publish thì không thu hồi được"
    - "`@EventListener`, vì nó chạy ngay khi publish, trước lúc commit"
  answer: 3
  why: "`@EventListener` chạy đồng bộ ngay khi publish nên email đã đi dù dữ liệu rollback. `@TransactionalEventListener` mặc định là `AFTER_COMMIT` nên không chạy khi rollback."
  wrong:
    - "Mặc định nó chờ `AFTER_COMMIT`, nên transaction rollback thì nó không chạy và không email nào được gửi."
    - "Spring không huỷ gì cả: `@EventListener` đã chạy xong ngay tại dòng publish, trước khi rollback xảy ra."
    - "Chỉ `@EventListener` đã chạy. `@TransactionalEventListener` chờ commit, mà commit không bao giờ tới."
---

## Trả lời ngắn

`@EventListener` chạy ngay khi publish, trong cùng transaction. `@TransactionalEventListener` mặc định chờ commit xong mới chạy. Event không được mất thì ghi outbox rồi gửi Kafka.

```mermaid
flowchart TD
  T["Transaction: lưu order"] -->|"publish event"| E["@EventListener<br/>chạy ngay, trong tx"]
  T -->|"commit xong"| A["@TransactionalEventListener<br/>AFTER_COMMIT"]
  A -->|"crash: mất event"| K["Cần bền: outbox + Kafka"]
```

**3 ý phải nói:**

1. `@EventListener` chạy trước commit.
2. `AFTER_COMMIT` chạy sau commit, crash vẫn mất.
3. Khác service hoặc phải bền: outbox + Kafka.

## 1. Email đã gửi nhưng transaction rollback

Khách đặt chỗ, `book()` lưu booking, publish `BookingCreated`, rồi commit thất bại. Nếu listener dùng `@EventListener`, email xác nhận đã đi cho một booking không tồn tại trong DB. Listener kiểu này chạy đồng bộ ngay tại dòng publish, nên exception của nó cũng có thể làm rollback cả việc đặt chỗ.

## 2. Gửi email sau commit bằng `@TransactionalEventListener`

```java
@Transactional
public Booking book(BookCmd cmd) {
    var b = repo.save(Booking.from(cmd));
    events.publishEvent(new BookingCreated(b.id()));
    return b;
}
@TransactionalEventListener @Async
void sendEmail(BookingCreated e) { mailer.confirm(e.bookingId()); }
```

Spring giữ event lại tới khi commit xong mới gọi `sendEmail`; rollback thì bỏ qua. Mail server lỗi lúc này không ảnh hưởng booking đã lưu. `@Async` đưa việc gửi sang thread khác để người dùng khỏi chờ.

## 3. Chọn Spring event hay Kafka kèm outbox

Spring event chỉ sống trong bộ nhớ của một app. Nó hợp với việc mất cũng chấp nhận được, như xoá cache hay gửi email phụ. Khi service khác cần nhận event, hoặc event phải được gửi lại tới khi thành công, hãy dùng Kafka.

Gửi Kafka ngay trong transaction DB lại gặp đúng lỗi ở mục 1: message đã đi mà DB rollback. Vì vậy ghi event vào bảng outbox trong cùng transaction, rồi một tiến trình riêng đọc bảng đó và đẩy sang Kafka.

## Câu hỏi nối tiếp

- **Có cách bền trong cùng app không?** Spring Modulith lưu event vào DB tới khi listener chạy xong.
- **Listener `AFTER_COMMIT` muốn ghi DB?** Mở transaction mới bằng `REQUIRES_NEW`, vì transaction cũ đã commit.
- **Bẫy:** `@TransactionalEventListener` vẫn có thể mất event. App crash ngay sau commit thì booking còn đó nhưng email không bao giờ được gửi.
