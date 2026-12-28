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

Kafka consumer thường chạy at-least-once, nên message có thể tới hai lần. Lưu `eventId` vào bảng có unique key, chung transaction với việc xử lý. Giữ bảng đó ít nhất bằng retention của topic.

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

## 1. Chống xử lý trùng bằng bảng dedup

Consumer chết khi ví đã trừ 200.000 đồng, DB đã commit nhưng offset chưa. Consumer khác nhận partition, đọc lại từ offset cũ và gặp đúng `PaymentCaptured` đó. Không chặn thì khách mất 400.000.

```sql
INSERT INTO processed_event(consumer, event_id) VALUES ('wallet', :eventId)
ON CONFLICT DO NOTHING;
-- 1 dòng: event mới, trừ tiền trong cùng transaction
-- 0 dòng: đã xử lý, bỏ qua rồi commit offset
```

Dòng này commit cùng lúc với lần trừ tiền, nên lần hai chèn 0 dòng và dừng. Lần đầu bị rollback thì nó mất theo, message tới lại vẫn được xử lý.

## 2. Khi nào không cần bảng dedup

`UPDATE orders SET status = 'PAID'` chạy mấy lần cũng ra một kết quả, upsert cũng vậy. Event có số version thì chỉ áp dụng khi nó lớn hơn version đang lưu.

Gửi email hay gọi cổng thanh toán thì transaction DB không với tới. Gửi kèm `eventId` làm idempotency key để bên nhận tự chặn trùng, nếu họ hỗ trợ.

## 3. Nên giữ bảng dedup bao lâu

Topic giữ 7 ngày thì bảng giữ ít nhất 7 ngày, vì message còn trong topic là còn có thể bị đọc lại. Cộng thêm vài ngày, vì Kafka xoá theo segment nên message có thể ở quá hạn. Có phát lại từ dead letter topic thì tính theo hạn của topic đó. Dòng cũ để một job hằng ngày xoá.

## Câu hỏi nối tiếp

- **`eventId` sinh ở đâu?** Ở phía gửi, một lần cho mỗi event, retry vẫn giữ nguyên.
- **Bật `enable.idempotence` ở producer có đủ?** Không, nó chỉ chặn bản trùng do producer retry.
- **Bẫy:** `SELECT` xem đã xử lý chưa rồi mới xử lý thì hai consumer chạy sát nhau đều thấy "chưa", và tiền bị trừ hai lần. Để unique key quyết định.
