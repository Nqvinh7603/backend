---
title: "@EventListener và @TransactionalEventListener khác nhau thế nào? Khi nào dùng Kafka thay Spring event?"
level: mid
access: pro
order: 430
subtopic: aop-proxy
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
---

## Trả lời ngắn

**`@EventListener`** chạy **ngay khi publish, trong cùng transaction**; **`@TransactionalEventListener`** (mặc định `AFTER_COMMIT`) **chỉ chạy khi đã commit**. Phản ứng ở service khác hoặc **phải bền** thì dùng **Kafka qua outbox**.

```mermaid
flowchart TD
  T["Transaction: lưu order"] -->|"publish event"| E["@EventListener<br/>chạy ngay, trong tx"]
  T -->|"commit xong"| A["@TransactionalEventListener<br/>AFTER_COMMIT"]
  A -->|"crash: mất event"| K["Cần bền: outbox + Kafka"]
```

**3 ý phải nói:**

1. **`@EventListener`** đồng bộ, trong transaction: lỗi listener có thể **rollback nghiệp vụ**, và có thể phản ứng với dữ liệu sau đó bị rollback.
2. **`@TransactionalEventListener`** chạy **sau commit**, nhưng app crash thì **vẫn mất event**.
3. Cùng service và mất được: Spring event; khác service hoặc phải bền: **outbox + Kafka**.

## 1. Code trông thế nào?

```java
@Transactional
public Booking book(BookCmd cmd) {
    var b = repo.save(Booking.from(cmd));
    events.publishEvent(new BookingCreated(b.id()));
    return b;
}

@TransactionalEventListener(phase = AFTER_COMMIT)
@Async   // không chặn request
void sendEmail(BookingCreated e) { mailer.confirm(e.bookingId()); }
```

## 2. Hai loại listener khác nhau ở đâu?

| Tiêu chí | `@EventListener` | `@TransactionalEventListener` |
|---|---|---|
| Chạy khi | ngay lúc publish | sau pha của transaction (`AFTER_COMMIT`, `AFTER_ROLLBACK`, `BEFORE_COMMIT`...) |
| Lỗi listener | ném lên publisher, có thể rollback | không ảnh hưởng commit đã xong |
| Không có transaction | vẫn chạy | mặc định bị bỏ qua (trừ `fallbackExecution = true`) |

## 3. `AFTER_COMMIT` có bẫy gì?

- **Transaction cũ đã kết thúc**: muốn ghi DB phải mở transaction mới (`@Transactional(propagation = REQUIRES_NEW)` hoặc `@Async`).
- **App crash ngay sau commit**: event biến mất, **không có retry**.

## 4. Spring event hay Kafka?

| Tiêu chí | Spring event | Kafka |
|---|---|---|
| Phạm vi | trong cùng ứng dụng | giữa các service |
| Bền | không | có, retry, replay |
| Consumer | listener trong process | nhiều consumer độc lập |
| Hợp với | xoá cache, ghi metric, email không quan trọng | nghiệp vụ phải xảy ra |

**Đừng gửi Kafka trực tiếp trong transaction DB** (dual write: event cho booking đã rollback, hoặc mất event khi crash sau commit). Dùng **transactional outbox**: ghi event vào bảng `outbox` cùng transaction, relay/Debezium đẩy sang Kafka.

## Câu hỏi nối tiếp

- **Có cách gần outbox trong process không?** Spring Modulith có event publication registry: lưu event cho tới khi listener hoàn tất.
- **Thứ tự nhiều listener?** Dùng `@Order`.
- **Đảm bảo giao nhận?** Spring event là at-most-once; outbox + Kafka là at-least-once, nên listener phải idempotent.
- **Bẫy:** "`@TransactionalEventListener` đảm bảo event không bị mất." Nó chỉ không chạy cho transaction rollback; crash vẫn mất.
