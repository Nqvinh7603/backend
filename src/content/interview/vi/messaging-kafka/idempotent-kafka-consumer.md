---
title: "Thiết kế Kafka consumer idempotent thế nào, và bảng processed message nên giữ bao lâu?"
level: mid
access: free
order: 180
tags: [idempotency, kafka, consumer]
posts: [idempotency-kafka-va-ipn-thanh-toan]
related: [messaging-delivery-semantics, kafka-dual-write-outbox, payment-ipn-vs-return-url]
---

## Trả lời ngắn

Vì Kafka giao at-least-once, consumer phải cho ra cùng kết quả dù nhận một message nhiều lần. Cách phổ biến: mỗi event có `eventId` duy nhất; trong cùng transaction DB với việc xử lý, insert `eventId` vào bảng `processed_message` có unique key; nếu vi phạm unique thì bỏ qua. Ngoài ra có thể dựa vào thao tác vốn idempotent (upsert, set trạng thái theo version). Bảng dedup cần giữ ít nhất bằng cửa sổ có thể xảy ra trùng lặp, thường là retention của topic cộng biên.

## Giải thích sâu

```java
@Transactional
public void handle(PaymentEvent e) {
    int inserted = jdbc.update(
        "INSERT INTO processed_message(consumer, event_id, processed_at) " +
        "VALUES (?, ?, now()) ON CONFLICT DO NOTHING", "billing", e.id());
    if (inserted == 0) return;                 // đã xử lý
    accountRepo.credit(e.accountId(), e.amount());
}
// commit offset sau khi transaction commit
```

Điểm quan trọng: insert dedup và side effect phải trong cùng transaction. Nếu kiểm tra ở Redis rồi ghi DB riêng, crash giữa hai bước vẫn gây mất hoặc trùng.

### Các cách khác

- Idempotent tự nhiên: `UPDATE order SET status='PAID' WHERE id=? AND status='PENDING'`, upsert theo khoá nghiệp vụ.
- Version: chỉ áp dụng event có version lớn hơn trạng thái hiện tại; vừa chống trùng vừa chống đảo thứ tự.
- Side effect ra bên ngoài (gọi cổng thanh toán, gửi email): truyền idempotency key cho bên nhận, hoặc ghi "ý định" vào outbox và để bên gửi tự dedup.

### Giữ bao lâu

Trùng lặp đến từ retry của producer (vài phút), rebalance (vài giây đến phút), reset offset hoặc replay (tới mức retention, ví dụ 7 ngày). Giữ ít nhất bằng retention + vài ngày, partition bảng theo ngày để xoá rẻ (`DROP PARTITION`). Với khối lượng rất lớn, có thể chỉ giữ ngắn hạn và dựa vào version cho trường hợp replay.

## Mẹo trả lời / Câu hỏi nối tiếp

- `eventId` phải do producer sinh và ổn định qua retry, không sinh lại ở consumer.
- Hỏi tiếp: Kafka exactly-once có thay được việc này không? Không, khi đích là DB hay API bên ngoài.
- Ý Senior: khoá dedup nên gồm tên consumer để nhiều consumer group dùng chung bảng.
- **Hiểu lầm thường gặp:** kiểm tra "đã xử lý chưa" rồi mới xử lý là đủ. Không atomic thì hai consumer đồng thời đều thấy "chưa".
