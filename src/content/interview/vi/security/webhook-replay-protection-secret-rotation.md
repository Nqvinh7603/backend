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

**Chữ ký một mình không chống gửi lại**: request hợp lệ bị bắt lại vẫn hợp lệ. Phải **ký cả timestamp và nonce**, cộng **idempotency theo mã sự kiện**; xoay secret bằng **`kid`**.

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

## 1. Kiểm request đến thế nào?

Giống séc có ghi ngày: chữ ký chứng minh séc thật, nhưng phải xem ngày để không ai đem tờ séc cũ đi rút lần nữa.

- Kiểm chữ ký trên `timestamp + "." + rawBody`.
- Timestamp lệch quá 5 phút: từ chối.
- Nonce đã thấy trong Redis (TTL ≥ cửa sổ): từ chối.
- Mã sự kiện đã xử lý trong bảng `processed_events`: trả 200, không làm lại.

## 2. Xoay secret không downtime ra sao?

- Nạp cả khoá cũ `k1` và khoá mới `k2`, chọn theo `kid` trong header.
- Bên gửi chuyển sang ký bằng `k2`.
- Chờ hết request ký bằng `k1` rồi gỡ khoá cũ.

## 3. Vì sao idempotency vẫn bắt buộc?

Bên gửi tự retry khi không nhận được 200 kịp thời; cùng một sự kiện có thể tới nhiều lần một cách hợp lệ, nên xử lý phải chạy được nhiều lần mà kết quả như một lần.

## Câu hỏi nối tiếp

- **Ký bằng RSA thì có chống gửi lại không?** Không, mọi loại chữ ký đều chỉ chống sửa.
- **Xoay khoá mã hoá dữ liệu thì sao?** Lưu `keyId` cạnh dữ liệu, mã hoá lại dần ở nền.
- **Bẫy:** "Đã ký HMAC thì không ai gửi lại được." Request bắt được vẫn có chữ ký hợp lệ.
