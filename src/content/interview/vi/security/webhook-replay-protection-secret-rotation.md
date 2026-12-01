---
title: "Chống replay cho webhook/API đối tác và xoay secret ký mà không downtime thế nào?"
level: senior
access: pro
order: 620
subtopic: service-to-service
tags: [webhook, replay-attack, key-rotation, hmac]
posts: [tan-cong-web-va-owasp-top-10, ma-hoa-hash-va-chu-ky-so]
related: [hmac-vs-digital-signature, aes-gcm-encrypt-pii-column]
quiz:
  question: "Webhook đã ký HMAC đúng chuẩn. Kẻ tấn công bắt được một request hợp lệ và gửi lại y nguyên sau 1 giờ. Cái gì chặn được?"
  options:
    - "Chữ ký HMAC, vì mỗi chữ ký chỉ hợp lệ một lần"
    - "HTTPS, vì TLS tự chống replay ở tầng ứng dụng"
    - "Ký kèm timestamp và nonce, từ chối request quá cửa sổ"
    - "Đổi sang chữ ký số RSA thay cho HMAC"
  answer: 2
  why: "Chữ ký chỉ chống sửa: request bắt được vẫn hợp lệ nguyên vẹn, RSA hay HMAC đều vậy. Timestamp trong phần được ký chặn request cũ, nonce chặn gửi lại trong cửa sổ, idempotency theo mã sự kiện lo phần còn lại."
---

## Trả lời ngắn

**Chữ ký một mình không chống replay**: request hợp lệ bị bắt lại vẫn hợp lệ. Phải **ký cả timestamp và nonce**, từ chối request quá cửa sổ (ví dụ 5 phút) hoặc nonce đã thấy, cộng **idempotency theo mã sự kiện**; xoay secret bằng **`kid`** và giai đoạn **chấp nhận cả khoá cũ lẫn mới**.

```mermaid
flowchart TD
  R["Webhook tới"] --> T{"Timestamp lệch ≤ 5 phút?"}
  T -->|"có"| S{"HMAC đúng với khoá kid?"}
  S -->|"có"| N{"SETNX nonce mới?"}
  N -->|"có"| P["Xử lý, event_id UNIQUE"]
  T -->|"không"| X["Từ chối"]
```

**3 ý phải nói:**

1. Chữ ký lo **toàn vẹn**, timestamp + nonce lo **độ tươi**, idempotency (`processed_events`) lo **tác dụng nghiệp vụ**; bên gửi retry nên idempotency luôn bắt buộc.
2. **Kiểm chữ ký trước rồi mới ghi nonce**, TTL nonce ≥ cửa sổ timestamp.
3. Xoay khoá: nạp **cả `k1`, `k2`**, bên ký chuyển sang `kid=k2`, chờ hết dữ liệu ký bằng `k1` rồi gỡ; **mỗi đối tác một secret**.

## 1. Kiểm request đến thế nào?

```java
long ts = Long.parseLong(req.getHeader("X-Timestamp"));
if (Math.abs(now - ts) > 300) throw unauthorized();
String payload = ts + "." + nonce + "." + rawBody;
if (!verifyHmac(keys.get(kid), payload, signature)) throw unauthorized();
// chỉ ghi nonce SAU khi chữ ký hợp lệ, nguyên tử
Boolean fresh = redis.opsForValue().setIfAbsent("nonce:" + kid + ":" + nonce, "1", Duration.ofMinutes(10));
if (!Boolean.TRUE.equals(fresh)) throw conflict();
```

- **Kiểm chữ ký trước khi ghi nonce**, nếu không kẻ tấn công spam nonce rác làm đầy Redis.
- **TTL nonce ≥ cửa sổ timestamp**, nên bộ nhớ có giới hạn.
- **Nghiệp vụ**: bảng `processed_events(event_id UNIQUE)`; xử lý lại cùng sự kiện là no-op. Bên gửi webhook thường retry, nên idempotency là bắt buộc dù không có kẻ tấn công.

## 2. Xoay secret không downtime ra sao?

1. Tạo khoá mới `k2` trong secret manager/KMS; bên kiểm nạp **cả `k1`, `k2`** (reload động, không cần deploy).
2. Bên ký chuyển sang `k2`, gửi `kid=k2` trong header (hoặc gửi song song hai chữ ký như Stripe).
3. Chờ hết thời gian sống của dữ liệu ký bằng `k1` (retry webhook, token còn hạn) rồi gỡ `k1`.

**Secret bị lộ**: xoay ngay, điều tra sau, rút ngắn giai đoạn chấp nhận khoá cũ.

## 3. Khoá mã hoá dữ liệu thì xoay thế nào?

Envelope encryption: xoay KEK **chỉ cần mã hoá lại DEK**. Ciphertext cũ mang `keyId` nên vẫn giải mã được; re-encrypt dần bằng job nền.

## Câu hỏi nối tiếp

- **Đồng hồ hai bên lệch?** Dùng NTP, cửa sổ vài phút; trả lỗi rõ để đối tác biết.
- **Vì sao mỗi đối tác một secret?** Lộ một bên không ảnh hưởng bên khác, thu hồi được từng đối tác.
- **Có nên log nonce bị từ chối?** Có, và cảnh báo khi tăng đột biến: dấu hiệu replay hoặc lỗi phía đối tác.
- **Bẫy:** "Chỉ cần timestamp là đủ." Trong cửa sổ 5 phút request vẫn replay được nhiều lần.
