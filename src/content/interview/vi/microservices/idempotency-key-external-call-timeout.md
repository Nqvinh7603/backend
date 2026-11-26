---
title: "Gọi API tạo giao dịch bị timeout thì có gửi lại không, và claim idempotency key thế nào khi có lời gọi ra ngoài?"
level: senior
access: pro
order: 190
tags: [idempotency, timeout, distributed-systems]
posts: [idempotency-trong-he-thong-phan-tan, timeout-retry-va-circuit-breaker]
related: [idempotency-distributed-systems, timeout-retry-backoff-jitter, payment-reconciliation-late-ipn]
---

## Trả lời ngắn

Timeout nghĩa là "không biết": bên kia có thể đã tạo giao dịch. Chỉ gửi lại khi có idempotency key (cùng key, bên kia trả kết quả cũ); không có key thì hỏi trạng thái theo mã tham chiếu của mình, đánh dấu `UNKNOWN` và để đối soát giải quyết. Phía mình, nếu toàn bộ nghiệp vụ nằm trong một DB thì claim key trong cùng transaction; nếu có lời gọi ra ngoài thì dùng hai pha IN_PROGRESS → COMPLETED.

## Giải thích sâu

### Một transaction

Key, thay đổi dữ liệu và response commit cùng nhau; request trùng đồng thời tự chờ ở unique index rồi thấy bản ghi đã có. Đơn giản và đúng, nhưng chỉ khi không có I/O ra ngoài.

### Hai pha

```text
1. INSERT idempotency_key(key, status=IN_PROGRESS, locked_until=now()+30s)  -- commit
2. Gọi API ngoài, truyền chính key đó (Idempotency-Key header)
3. UPDATE status=COMPLETED, response=...                                     -- commit
```

Không thể giữ transaction mở trong lúc chờ HTTP. Phải xử lý:
- Request trùng khi key đang IN_PROGRESS → trả `409` (hoặc chờ ngắn).
- Key kẹt vì process chết giữa bước 2 và 3 → lease hết hạn cho phép lần sau tiếp tục; an toàn chỉ vì lời gọi ngoài cũng idempotent theo key.
- Lưu fingerprint request: cùng key mà khác body → `422`.

### Một bug thật

Người dùng báo "phòng đã có người đặt" dù vừa đặt thành công: lần retry chạy lại toàn bộ luồng và thấy các đêm đã BOOKED bởi chính lần đầu. Sửa: unique `(user_id, request_id)`, claim trước khi lock availability, lần lặp trả lại booking cũ.

Connect timeout (request chưa đi) thì retry an toàn hơn read timeout.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Key giữ bao lâu?" → lâu hơn cửa sổ retry của client (thường 24 giờ), rồi dọn bằng TTL.
- Ý Senior: key do client sinh (UUID) cho mỗi ý định nghiệp vụ, không sinh lại mỗi lần retry.
- Trạng thái `UNKNOWN` cần quy trình: job query + đối soát, không để người dùng tự bấm lại.
- **Hiểu lầm thường gặp:** timeout nghĩa là thất bại, cứ gửi lại. Đó là cách trừ tiền khách hai lần.
