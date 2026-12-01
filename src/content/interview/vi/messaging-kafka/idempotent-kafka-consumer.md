---
title: "Thiết kế Kafka consumer idempotent thế nào, và bảng processed message nên giữ bao lâu?"
level: mid
access: free
order: 510
subtopic: reliable-processing
tags: [idempotency, kafka, consumer]
posts: [idempotency-kafka-va-ipn-thanh-toan]
related: [messaging-delivery-semantics, kafka-dual-write-outbox, payment-ipn-vs-return-url]
quiz:
  question: "Consumer trừ tiền ví khi nhận `PaymentCaptured` rồi crash trước khi commit offset. Sau rebalance, message được giao lại. Cách nào tránh trừ tiền hai lần?"
  options:
    - "Lưu `eventId` vào bảng dedup unique, cùng transaction với việc trừ tiền"
    - "Bật `enable.idempotence=true` ở producer để broker loại bản trùng"
    - "Bật auto-commit để offset được commit trước khi crash"
    - "Đặt `acks=all` để broker chỉ giao mỗi message đúng một lần"
  answer: 0
  why: "Kafka giao at-least-once nên nhận lặp là bình thường; chỉ consumer tự dedup cùng transaction mới chặn được. Idempotent producer chỉ loại bản trùng khi producer retry, không chống giao lại cho consumer."
---

## Trả lời ngắn

Kafka giao **at-least-once** nên consumer phải cho **cùng kết quả dù nhận lặp**: lưu **`eventId`** vào bảng dedup có unique key **trong cùng transaction** với việc xử lý; trùng thì bỏ qua.

```mermaid
flowchart TD
  M["Nhận event + eventId"] --> T["Mở transaction DB"]
  T --> I["INSERT processed_message"]
  I -->|"trùng unique key"| S["Bỏ qua, commit offset"]
  I -->|"insert được"| P["Xử lý nghiệp vụ"]
  P --> C["Commit DB, rồi offset"]
```

**3 ý phải nói:**

1. **At-least-once** nên message có thể lặp; consumer phải **idempotent**, không trông vào broker.
2. **`eventId` + bảng dedup unique**, cùng transaction với side effect; hoặc thao tác vốn idempotent (**upsert**, **version**).
3. Gọi hệ thống ngoài thì gửi **idempotency key**; giữ bảng dedup **≥ retention của topic**.

## 1. Viết consumer idempotent thế nào?

```java
@Transactional
public void handle(PaymentEvent e) {
    int inserted = jdbc.update(
        "INSERT INTO processed_message(consumer, event_id, processed_at) " +
        "VALUES (?, ?, now()) ON CONFLICT DO NOTHING", "billing", e.id());
    if (inserted == 0) return;                       // đã xử lý rồi
    accountRepo.credit(e.accountId(), e.amount());
}
// commit offset sau khi transaction commit
```

**Insert dedup và side effect phải cùng transaction.** Kiểm ở Redis rồi ghi DB riêng thì crash giữa hai bước vẫn gây mất hoặc trùng.

## 2. Còn cách nào khác?

| Cách | Ví dụ |
|---|---|
| Idempotent tự nhiên | `UPDATE order SET status='PAID' WHERE id=? AND status='PENDING'`; upsert theo khoá nghiệp vụ |
| Version | Chỉ áp event có version lớn hơn trạng thái hiện tại: chống cả trùng lẫn đảo thứ tự |
| Side effect ra ngoài | Truyền **idempotency key** cho bên nhận (cổng thanh toán, email), hoặc ghi "ý định" vào outbox |

## 3. Bảng dedup giữ bao lâu?

Trùng lặp đến từ:

- **Retry của producer**: vài phút.
- **Rebalance**: vài giây tới vài phút.
- **Reset offset hoặc replay**: tới mức retention (ví dụ 7 ngày).

Giữ **ít nhất bằng retention + vài ngày**, partition bảng theo ngày để xoá rẻ (`DROP PARTITION`). Khối lượng rất lớn thì chỉ giữ ngắn hạn và dựa vào version cho trường hợp replay.

## Câu hỏi nối tiếp

- **`eventId` sinh ở đâu?** Ở producer, ổn định qua retry; không sinh lại ở consumer. Khoá dedup nên gồm tên consumer để nhiều group dùng chung bảng.
- **Kafka exactly-once có thay được việc này?** Không, khi đích là DB hay API bên ngoài.
- **Bẫy:** "Kiểm tra đã xử lý chưa rồi mới xử lý là đủ." Không atomic thì hai consumer đồng thời đều thấy "chưa".
