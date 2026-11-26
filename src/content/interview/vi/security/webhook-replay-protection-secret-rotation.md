---
title: "Chống replay cho webhook/API đối tác và xoay secret ký mà không downtime thế nào?"
level: senior
access: pro
order: 200
tags: [webhook, replay-attack, key-rotation, hmac]
posts: [tan-cong-web-va-owasp-top-10, ma-hoa-hash-va-chu-ky-so]
related: [hmac-vs-digital-signature, aes-gcm-encrypt-pii-column, searchable-encrypted-pii-blind-index]
---

## Trả lời ngắn

Chữ ký một mình không chống replay: request hợp lệ bị bắt lại vẫn hợp lệ. Cần ký cả timestamp và nonce, từ chối timestamp lệch quá cửa sổ (ví dụ 5 phút) và nonce đã thấy trong cửa sổ đó, cộng idempotency theo mã giao dịch ở tầng nghiệp vụ. Xoay secret không downtime dựa trên `key_id` gắn vào mọi chữ ký và một giai đoạn bên kiểm chấp nhận cả khoá cũ lẫn mới.

## Giải thích sâu

### Kiểm request đến

```java
long ts = Long.parseLong(req.getHeader("X-Timestamp"));
if (Math.abs(now - ts) > 300) throw unauthorized();
String payload = ts + "." + nonce + "." + rawBody;
if (!verifyHmac(keys.get(kid), payload, signature)) throw unauthorized();
// chỉ ghi nonce SAU khi chữ ký hợp lệ, nguyên tử
Boolean fresh = redis.opsForValue().setIfAbsent("nonce:" + kid + ":" + nonce, "1", Duration.ofMinutes(10));
if (!Boolean.TRUE.equals(fresh)) throw conflict();
```

- Kiểm chữ ký trước khi ghi nonce, nếu không kẻ tấn công spam nonce rác làm đầy Redis.
- TTL của nonce ≥ cửa sổ timestamp, nên bộ nhớ có giới hạn.
- Nghiệp vụ: bảng `processed_events(event_id UNIQUE)` — xử lý lại cùng sự kiện là no-op. Bên gửi webhook thường retry, nên idempotency là bắt buộc dù không có kẻ tấn công.

### Xoay secret/khoá không downtime

1. Tạo khoá mới `k2` trong secret manager/KMS; bên kiểm nạp cả `k1`, `k2` (reload động, không cần deploy).
2. Bên ký chuyển sang `k2`, gửi `kid=k2` trong header (hoặc gửi song song hai chữ ký như Stripe).
3. Chờ hết thời gian sống của dữ liệu ký bằng `k1` (retry webhook, token còn hạn) rồi gỡ `k1`.

Với khoá mã hoá dữ liệu: envelope encryption nên xoay KEK chỉ cần mã hoá lại DEK; ciphertext cũ mang `keyId` nên vẫn giải mã được, re-encrypt dần bằng job nền. Nếu secret bị lộ: xoay ngay, điều tra sau, rút ngắn giai đoạn chấp nhận khoá cũ.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Đồng hồ hai bên lệch thì sao?" → dùng NTP, cửa sổ vài phút; trả lỗi rõ để đối tác biết.
- Ý ghi điểm: phân biệt ba lớp — chữ ký (toàn vẹn), timestamp + nonce (tươi), idempotency (tác dụng nghiệp vụ).
- Nhắc mỗi đối tác một secret riêng để lộ một bên không ảnh hưởng bên khác và thu hồi được từng đối tác.
- **Hiểu lầm thường gặp:** "Chỉ cần timestamp là đủ" — trong cửa sổ 5 phút request vẫn replay được nhiều lần.
