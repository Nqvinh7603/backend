---
title: "Chống replay cho webhook/API đối tác và xoay secret ký mà không downtime thế nào?"
level: senior
access: max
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
  wrong:
    - "HMAC chỉ phụ thuộc secret và nội dung: gửi lại y nguyên thì chữ ký vẫn khớp, không có gì đếm số lần dùng."
    - "TLS chỉ chống replay bên trong một kết nối. Kẻ có được request sẽ mở kết nối mới và gửi lại."
    - "RSA chỉ đổi cách kiểm chữ ký sang public key. Request bắt được gửi lại thì chữ ký vẫn đúng."
---

## Trả lời ngắn

Chữ ký chỉ chống sửa, request bị bắt lại vẫn hợp lệ. Ký kèm timestamp và nonce, xử lý idempotent, xoay secret bằng `kid`.

```mermaid
flowchart TD
  R["Webhook tới"] --> T{"Timestamp lệch ≤ 5 phút?"}
  T -->|"có"| S{"HMAC đúng với khoá kid?"}
  S -->|"có"| N{"SETNX nonce mới?"}
  N -->|"có"| P["Xử lý, event_id UNIQUE"]
  T -->|"không"| X["Từ chối"]
```

**3 ý phải nói:**

1. Từ chối request quá 5 phút.
2. Kiểm chữ ký trước rồi mới ghi nonce.
3. Mỗi đối tác một secret.

## 1. Ký kèm timestamp và nonce để chặn webhook gửi lại

Webhook ký lúc 10:00 bị kẻ khác gửi lại lúc 11:00, nguyên từng byte nên HMAC vẫn khớp. Muốn chặn, bên gửi ký trên `timestamp + "." + nonce + "." + rawBody`, bên nhận kiểm lần lượt:

1. Timestamp lệch quá 5 phút thì từ chối. Bản gửi lúc 11:00 dừng ở đây.
2. HMAC sai thì từ chối.
3. Nonce đã có trong Redis thì từ chối, để chặn bản gửi lại trong vòng 5 phút.

Giữ nonce 10 phút, vì timestamp được lệch 5 phút về cả hai phía. Nonce phải được ký, nếu không kẻ gửi lại chỉ việc thay nonce.

## 2. `event_id` UNIQUE chống xử lý trùng khi đối tác retry

Đối tác chưa nhận được 200 thì ký lại với timestamp và nonce mới, qua hết ba bước. Lưu `event_id` UNIQUE vào bảng `processed_events`, cùng transaction với phần xử lý. Gặp mã đã có thì trả 200 và không làm lại.

## 3. Xoay khoá ký webhook từ `k1` sang `k2`

Bên nhận nạp cả hai khoá trước, chọn theo `kid` trong header, rồi bên gửi mới chuyển sang ký bằng `k2`. Làm ngược thì mọi webhook ký bằng `k2` bị từ chối. Khi log không còn `kid=k1` thì gỡ khoá cũ. Riêng khi `k1` đã lộ thì gỡ ngay, chịu rớt vài request.

## Câu hỏi nối tiếp

- **Ký bằng RSA thì có chống gửi lại không?** Không, mọi chữ ký chỉ chống sửa.
- **Xoay khoá mã hoá dữ liệu thì sao?** Lưu `keyId` cạnh dữ liệu, mã hoá lại dần ở nền.
- **Bẫy:** Ghi nonce trước khi kiểm chữ ký thì ai cũng nhét được nonce rác vào Redis, chiếm trước nonce của request thật.
