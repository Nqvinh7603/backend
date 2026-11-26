---
title: "@EventListener và @TransactionalEventListener khác nhau thế nào? Khi nào dùng Kafka thay Spring event?"
level: mid
access: pro
order: 230
tags: [spring, events, transaction, kafka]
posts: [observer-pattern-va-spring-event]
related: [observer-pattern-pitfalls, ddd-bounded-context-integration]
---

## Trả lời ngắn

`@EventListener` chạy ngay khi event được publish, đồng bộ, trong cùng transaction của publisher — lỗi listener có thể rollback cả nghiệp vụ, và listener có thể phản ứng với dữ liệu sau đó bị rollback. `@TransactionalEventListener` (mặc định `AFTER_COMMIT`) chỉ chạy khi transaction đã commit thành công. Spring event phù hợp khi phản ứng nằm cùng service và mất được; khi phản ứng ở service khác hoặc phải bền thì dùng Kafka qua outbox.

## Giải thích sâu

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

| | `@EventListener` | `@TransactionalEventListener` |
|---|---|---|
| Chạy khi | Ngay lúc publish | Sau pha của transaction (`AFTER_COMMIT`, `AFTER_ROLLBACK`, `BEFORE_COMMIT`...) |
| Lỗi listener | Ném lên publisher, có thể rollback | Không ảnh hưởng commit đã xong |
| Không có transaction | Vẫn chạy | Mặc định bị bỏ qua (trừ `fallbackExecution = true`) |

Bẫy: trong `AFTER_COMMIT`, transaction cũ đã kết thúc; muốn ghi DB phải mở transaction mới (`@Transactional(propagation = REQUIRES_NEW)` hoặc `@Async`). Và nếu app crash ngay sau commit, event biến mất — không có retry.

### Spring event hay Kafka?
- **Spring event**: tách module trong cùng ứng dụng, phản ứng làm lại được hoặc mất được (xoá cache, ghi metric, gửi email không quan trọng).
- **Kafka**: phản ứng ở service khác, cần bền, retry, nhiều consumer độc lập, replay. Đừng gửi Kafka trực tiếp trong transaction DB (dual write: event cho booking đã rollback, hoặc mất event khi crash sau commit). Dùng **transactional outbox**: ghi event vào bảng `outbox` cùng transaction, relay/Debezium đẩy sang Kafka.

## Mẹo trả lời / Câu hỏi nối tiếp

- Spring Modulith có event publication registry: lưu event đã publish cho tới khi listener hoàn tất, gần như outbox in-process.
- Hay hỏi tiếp: thứ tự nhiều listener? Dùng `@Order`.
- Senior: nêu rõ đảm bảo giao nhận (at-most-once của Spring event vs at-least-once của outbox + Kafka) và yêu cầu listener idempotent.
- **Hiểu lầm thường gặp:** "`@TransactionalEventListener` đảm bảo event không bị mất". Nó chỉ đảm bảo không chạy cho transaction rollback; crash vẫn mất.
