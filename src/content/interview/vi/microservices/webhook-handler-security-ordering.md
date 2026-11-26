---
title: "Webhook khác polling thế nào, và handler webhook cần chống trùng, giả mạo, lệch thứ tự ra sao?"
level: mid
access: pro
order: 120
tags: [webhook, integration, idempotency, security]
posts: [tich-hop-api-ben-thu-ba]
related: [payment-ipn-vs-return-url, idempotency-distributed-systems, third-party-api-integration-adapter]
---

## Trả lời ngắn

Webhook là bên thứ ba chủ động gọi endpoint của mình khi có sự kiện; polling là mình định kỳ hỏi họ. Webhook nhanh và tiết kiệm request nhưng có thể mất, trùng, sai thứ tự, nên dùng webhook làm đường chính và polling làm lưới an toàn. Handler phải kiểm chữ ký trên body thô, chặn phát lại, dedupe theo event id, lưu rồi trả 2xx nhanh, và chỉ cho state machine đi tiến.

## Giải thích sâu

### Vì sao phải idempotent

Bên gửi giao theo at-least-once: không nhận được phản hồi hợp lệ kịp thì gửi lại (cổng kiểu VNPay gửi lại khoảng 10 lần trong 5 phút), có khi hai bản tới cùng lúc. Handler không idempotent sẽ cộng tiền hai lần, trừ kho hai lần.

### Checklist bảo vệ endpoint

- Kiểm HMAC hoặc chữ ký số trên **body thô** (parse rồi serialize lại sẽ lệch byte), so sánh thời gian hằng.
- Timestamp nằm trong phần được ký, từ chối nếu lệch quá ~5 phút; dedupe theo event id với unique constraint.
- Lọc IP nguồn chỉ là lớp phụ.
- Lưu nguyên văn, trả 2xx nhanh, xử lý bất đồng bộ.
- Trả đúng mã theo tài liệu, vì nó quyết định họ có retry không.

### Event `refunded` tới trước `succeeded`

Không áp theo thứ tự tới. Chuyển trạng thái bằng UPDATE có điều kiện:

```sql
UPDATE payment SET status = 'REFUNDED', version = version + 1
WHERE id = ? AND status IN ('SUCCEEDED', 'PENDING');
```

Event cũ tới sau (`succeeded` khi đã `REFUNDED`) bị bỏ qua thay vì ghi đè. Khi event không khớp trạng thái hiện tại, coi đó là tín hiệu: gọi API của nhà cung cấp lấy trạng thái mới nhất, áp qua cùng hàm cập nhật.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Endpoint webhook của bạn chết 1 giờ thì sao?" → họ retry có giới hạn; job polling/đối soát lấp phần mất.
- Ý Senior: tách nhận (ghi inbox) và xử lý (worker) để handler không bao giờ chậm vì logic nghiệp vụ.
- Lưu nguyên văn mọi event để điều tra và replay.
- **Hiểu lầm thường gặp:** webhook có thứ tự và chỉ tới một lần. Hầu như không nhà cung cấp nào cam kết điều đó.
