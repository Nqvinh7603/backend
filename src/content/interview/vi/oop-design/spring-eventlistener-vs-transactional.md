---
title: "@EventListener và @TransactionalEventListener khác nhau thế nào? Khi nào dùng Kafka thay Spring event?"
level: mid
access: pro
order: 460
subtopic: structural-behavioral-patterns
tags: [spring, events, transaction, kafka]
posts: [observer-pattern-va-spring-event]
related: [observer-pattern-pitfalls, ddd-bounded-context-integration]
---

## Trả lời ngắn

**`@EventListener`** chạy **ngay khi event được publish**, đồng bộ, **trong cùng transaction** của publisher: lỗi listener có thể rollback cả nghiệp vụ, và listener có thể phản ứng với dữ liệu **sau đó bị rollback**. **`@TransactionalEventListener`** (mặc định `AFTER_COMMIT`) **chỉ chạy khi transaction đã commit**. Spring event hợp khi phản ứng **nằm cùng service và mất được**; phản ứng ở service khác hoặc **phải bền** thì dùng **Kafka qua outbox**.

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

## Tóm tắt

- `@EventListener`: ngay lập tức, trong transaction.
- `@TransactionalEventListener`: sau commit (mặc định).
- `AFTER_COMMIT` vẫn mất event khi crash.
- Cần bền, khác service: outbox + Kafka.

## Câu hỏi nối tiếp

- **Có cách gần outbox trong process không?** Spring Modulith có event publication registry: lưu event cho tới khi listener hoàn tất.
- **Thứ tự nhiều listener?** Dùng `@Order`.
- **Đảm bảo giao nhận?** Spring event là at-most-once; outbox + Kafka là at-least-once, nên listener phải idempotent.
- **Bẫy:** "`@TransactionalEventListener` đảm bảo event không bị mất." Nó chỉ không chạy cho transaction rollback; crash vẫn mất.
