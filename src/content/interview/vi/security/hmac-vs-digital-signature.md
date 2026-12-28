---
title: "HMAC khác hash thường và chữ ký số thế nào, và vì sao đã có HTTPS vẫn cần ký request?"
level: mid
access: pro
order: 140
subtopic: foundations
tier: extended
tags: [hmac, digital-signature, tls]
posts: [ma-hoa-hash-va-chu-ky-so]
related: [encoding-hashing-encryption-signing, webhook-replay-protection-secret-rotation]
quiz:
  question: "Webhook gửi kèm `sha256(secret + body)` để bên nhận kiểm tra. Vấn đề là gì và nên dùng gì?"
  options:
    - "Không vấn đề, SHA-256 đủ mạnh nên ghép secret là an toàn"
    - "Tự chế dễ dính length extension; dùng HMAC chuẩn, so constant-time"
    - "Nên đổi sang MD5 để nhanh hơn với body lớn"
    - "Chỉ cần HTTPS là đủ, có thể bỏ chữ ký đi"
  answer: 1
  why: "`sha256(secret + message)` dính length extension attack: biết hash là nối thêm dữ liệu được mà không cần secret. HMAC miễn nhiễm; HTTPS chỉ bảo vệ đường truyền, không bảo vệ chính thông điệp."
  wrong:
    - "SHA-256 mạnh ở chống va chạm, nhưng ai biết hash vẫn tính tiếp được hash của body có nối thêm dữ liệu."
    - "MD5 cũng dính length extension, lại còn bị phá về va chạm. Vấn đề ở đây không phải tốc độ."
    - "HTTPS chỉ bảo vệ đường truyền, không cho biết ai gửi. Ai biết URL webhook cũng POST tới được."
---

## Trả lời ngắn

Hash thường ai cũng tính được nên không chứng minh ai gửi. HMAC cần secret chung của hai bên. Chữ ký số tạo bằng private key, ai có public key cũng kiểm được.

```mermaid
flowchart TD
  M["Thông điệp"] --> H["Hash: ai cũng tính"]
  M --> HM["HMAC: secret chung"]
  M --> SG["Chữ ký: private key"]
  HM -->|"ai kiểm được"| B1["Chỉ bên có secret"]
  SG -->|"ai kiểm được"| B2["Ai có public key"]
```

**3 ý phải nói:**

1. Không tự chế `sha256(secret + body)`.
2. So chữ ký theo constant-time.
3. HTTPS không thay được ký thông điệp.

## 1. `sha256(secret + body)` bị length extension attack

Webhook báo tiền về có body `order=7&amount=500000`, header chứa `sha256(secret + body)`. SHA-256 cho phép băm tiếp từ một hash đã có. Vì vậy người lấy được cặp này có thể nối thêm `&amount=900000` vào cuối và tính ra hash hợp lệ, chỉ cần đoán đúng độ dài secret.

HMAC băm hai lượt với secret nên tránh được lỗi này. Java có sẵn:

```java
Mac mac = Mac.getInstance("HmacSHA256");
mac.init(new SecretKeySpec(secret, "HmacSHA256"));
boolean ok = MessageDigest.isEqual(mac.doFinal(rawBody), received);   // so constant-time
```

## 2. HMAC cho hai bên, chữ ký số khi nhiều bên cùng kiểm

Cổng thanh toán gửi webhook cho một shop thì chọn HMAC, vì chỉ cần cấu hình một secret ở hai đầu. Đổi lại, shop cũng tự tạo được chữ ký y hệt, nên khi tranh chấp không chứng minh được ai đã ký.

Nhiều service cùng kiểm một JWT thì chọn chữ ký số như RS256 hoặc ES256. Chỉ nơi phát token giữ private key, các service lấy public key qua JWKS.

## 3. HTTPS kết thúc ở proxy, chữ ký đi cùng thông điệp

TLS thường dừng ở proxy, sau đó body không còn được bảo vệ. TLS cũng không cho biết ai gửi webhook. Chữ ký nằm trong request nên code xử lý vẫn kiểm được. Hãy ký kèm timestamp và từ chối request quá cũ để chống gửi lại.

## Câu hỏi nối tiếp

- **Ký trên dữ liệu nào?** Trên raw body bytes, không trên JSON đã parse lại.
- **Vì sao so constant-time?** So từng byte rồi dừng sớm làm lộ thời gian, kẻ gian đoán dần được chữ ký.
- **Bẫy:** Bỏ ký webhook vì đã có HTTPS thì ai biết URL cũng gửi được thông báo "đã thanh toán" giả.
