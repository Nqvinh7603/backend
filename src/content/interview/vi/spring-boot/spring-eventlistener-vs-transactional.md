---
title: "@EventListener và @TransactionalEventListener khác nhau thế nào? Khi nào dùng Kafka thay Spring event?"
level: mid
access: pro_only
order: 430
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

**`@EventListener`** chạy **ngay khi publish, trong cùng transaction**; **`@TransactionalEventListener`** (mặc định `AFTER_COMMIT`) **chỉ chạy khi đã commit**. Gửi sang service khác hoặc **không được mất** thì dùng **Kafka qua outbox**.

```mermaid
flowchart TD
  T["Transaction: lưu order"] -->|"publish event"| E["@EventListener<br/>chạy ngay, trong tx"]
  T -->|"commit xong"| A["@TransactionalEventListener<br/>AFTER_COMMIT"]
  A -->|"crash: mất event"| K["Cần bền: outbox + Kafka"]
```




**3 ý phải nói:**

1. `@EventListener` chạy ngay, trước commit.
2. `AFTER_COMMIT` chạy sau commit, crash vẫn mất.
3. Khác service hoặc phải bền: outbox + Kafka.

## 1. Khác nhau ở đâu?

Giống báo tin vui: `@EventListener` là gọi điện báo ngay khi vừa nộp hồ sơ (lỡ bị trả hồ sơ thì báo sai), `@TransactionalEventListener` là chờ có kết quả mới báo.

| | `@EventListener` | `@TransactionalEventListener` |
|---|---|---|
| Chạy khi | Ngay lúc publish | Sau commit |
| Transaction rollback | Đã chạy rồi | Không chạy |
| Lỗi listener | Có thể rollback nghiệp vụ | Không ảnh hưởng commit |

## 2. Code trông thế nào?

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

## 3. Khi nào dùng Kafka?

- **Spring event**: trong cùng app, mất cũng không sao (xoá cache, email không quan trọng).
- **Kafka**: giữa các service, phải bền và retry được.

Đừng gửi Kafka **ngay trong transaction DB**; ghi event vào bảng **outbox** cùng transaction, rồi một tiến trình đẩy sang Kafka.

## Câu hỏi nối tiếp

- **Có cách bền trong cùng app không?** Spring Modulith lưu event tới khi listener xong.
- **Listener `AFTER_COMMIT` muốn ghi DB?** Phải mở transaction mới (`REQUIRES_NEW`).
- **Bẫy:** "`@TransactionalEventListener` đảm bảo không mất event." App crash sau commit vẫn mất.
