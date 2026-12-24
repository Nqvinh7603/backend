---
title: "Thiết kế Kafka consumer idempotent thế nào, và bảng processed message nên giữ bao lâu?"
level: mid
access: pro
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
  wrong:
    - "Idempotent producer chỉ loại bản trùng khi producer retry. Ở đây broker giao lại cùng một message cho consumer."
    - "Auto-commit chạy theo chu kỳ, không biết đã trừ tiền chưa. Crash sai lúc thì hoặc trừ hai lần, hoặc mất message."
    - "`acks=all` là độ bền phía producer: chờ đủ replica rồi mới ACK. Nó không liên quan tới việc giao lại cho consumer."
---

## Trả lời ngắn

Kafka giao **at-least-once** (ít nhất một lần) nên message có thể **lặp**. Consumer phải cho **cùng kết quả dù nhận lặp**: lưu **`eventId`** vào bảng dedup unique **cùng transaction** với việc xử lý.

```mermaid
flowchart TD
  M["Nhận PaymentCaptured"] --> T["Mở transaction DB"]
  T --> D{"INSERT eventId vào bảng dedup"}
  D -->|"trùng key"| S["Bỏ qua, commit offset"]
  D -->|"mới"| W["Trừ tiền ví"]
  W --> C["Commit DB, rồi commit offset"]
```

**3 ý phải nói:**

1. Nhận lặp là chuyện bình thường.
2. Dedup cùng transaction với xử lý.
3. Gọi ra ngoài thì gửi idempotency key.

## 1. Viết consumer idempotent thế nào?

Giống thủ quỹ đóng dấu "đã chi" lên phiếu: phiếu đưa lại lần hai thấy dấu là không chi nữa.

```sql
INSERT INTO processed_event(consumer, event_id) VALUES ('wallet', :eventId);
-- trùng unique key thì bỏ qua; không thì trừ tiền trong cùng transaction
```

Consumer crash trước khi commit offset thì message được giao lại; dòng dedup đã commit cùng việc trừ tiền nên lần hai bị chặn.

## 2. Còn cách nào khác?

- Thao tác vốn idempotent: **upsert**, `SET status = 'PAID'` thay vì cộng dồn.
- **Version**: chỉ áp event có version lớn hơn bản đang có.
- Gọi API ngoài (email, cổng thanh toán): gửi `eventId` làm **idempotency key**.

## 3. Bảng dedup giữ bao lâu?

Ít nhất bằng **retention của topic**, vì message cũ hơn retention không thể được giao lại. Dọn bằng job xoá theo thời gian.

## Câu hỏi nối tiếp

- **`eventId` sinh ở đâu?** Ở producer, giữ nguyên qua các lần retry; khoá dedup nên gồm tên consumer.
- **Bật `enable.idempotence` ở producer có đủ?** Không: nó chỉ chống trùng khi producer retry, không chống giao lại cho consumer.
- **Bẫy:** "Kiểm tra đã xử lý chưa rồi mới xử lý là đủ." Không atomic thì hai consumer đồng thời đều thấy "chưa".
