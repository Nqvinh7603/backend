---
title: "Mã hoá một cột PII như số CCCD bằng AES trong Java cần chú ý gì?"
level: mid
access: pro
order: 150
subtopic: foundations
tier: extended
tags: [encryption, aes-gcm, pii, kms]
posts: [luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan]
related: [webhook-replay-protection-secret-rotation, password-storage-bcrypt-argon2]
quiz:
  question: "Mã hoá cột PII bằng AES-GCM, nhưng dùng một nonce cố định cho mọi dòng cho tiện. Hậu quả là gì?"
  options:
    - "Không sao, vì khoá vẫn được giữ bí mật trong KMS"
    - "Chỉ chậm hơn, vì GCM phải tính lại tag mỗi lần"
    - "Lặp nonce phá GCM: lộ thông tin bản rõ và giả mạo được tag"
    - "Dữ liệu không giải mã lại được, vì GCM bắt nonce khác nhau"
  answer: 2
  why: "GCM dựa trên CTR: cùng khoá và cùng nonce cho cùng keystream, còn lộ cả khoá xác thực. Phải sinh nonce 12 byte ngẫu nhiên mới mỗi lần và lưu cạnh ciphertext; giữ khoá kỹ đến đâu cũng không bù được."
  wrong:
    - "Giữ khoá kỹ không cứu được: cùng khoá, cùng nonce thì cùng keystream, XOR hai ciphertext là ra XOR hai bản rõ."
    - "GCM tính tag ở mọi lần mã hoá, nonce cố định hay không cũng vậy. Thứ mất ở đây là an toàn, không phải tốc độ."
    - "Vẫn giải mã bình thường, vì thuật toán không hề kiểm nonce có trùng hay không. Vì thế lỗi này rất khó phát hiện."
---

## Trả lời ngắn

Mã hoá bằng `AES/GCM/NoPadding`, mỗi lần một nonce 12 byte mới. Khoá nằm trong KMS hoặc Vault, không nằm trong code hay `application.yml`.

```mermaid
flowchart TD
  P["Số CCCD plaintext"] --> C["AES-GCM encrypt"]
  N["Nonce 12 byte mới"] --> C
  A["AAD: bảng, cột, ID"] --> C
  K["Data key từ KMS"] --> C
  C --> S["keyId + nonce +<br/>ciphertext + tag"]
```

**3 ý phải nói:**

1. Không dùng `Cipher.getInstance("AES")`: mặc định là ECB.
2. Lặp nonce là phá GCM.
3. Lưu keyId để xoay khoá.

## 1. Code mã hoá số CCCD trước khi ghi DB

Trước câu `INSERT`, số CCCD đi qua đoạn code dưới đây, và cột trong DB chỉ nhận một mảng byte.

```java
byte[] nonce = new byte[12]; random.nextBytes(nonce);       // SecureRandom, mới mỗi lần
Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
c.init(ENCRYPT_MODE, key, new GCMParameterSpec(128, nonce));
c.updateAAD(("user:" + id + ":cccd").getBytes());           // gắn với đúng dòng, cột
byte[] stored = concat(nonce, c.doFinal(plain));             // lưu nonce cạnh ciphertext
```

Nonce không cần giấu, nhưng không được dùng lại với cùng một khoá. Hai dòng chung khoá và nonce thì XOR hai ciphertext ra đúng XOR của hai số CCCD, và kẻ tấn công còn giả được tag.

## 2. GCM phát hiện sửa dữ liệu, AAD gắn ciphertext với đúng dòng

GCM kèm một tag 16 byte, ciphertext bị sửa một bit là giải mã báo lỗi. ECB không có tag, và cùng dữ liệu luôn ra cùng ciphertext.

AAD không được mã hoá nhưng được tính vào tag. Ở đây nó chứa id và tên cột, nên ai chép ciphertext của user 7 sang dòng của user 8 thì giải mã cũng báo lỗi.

## 3. Envelope encryption và `keyId` để xoay khoá

Khoá dùng để mã hoá cột gọi là data key. Bản thân nó được mã hoá bằng khoá chính nằm trong KMS, cách làm này gọi là envelope encryption. Mỗi bản ghi lưu kèm `keyId`: khi xoay khoá, dữ liệu mới dùng khoá mới, dòng cũ vẫn đọc được bằng khoá cũ và được mã hoá lại dần.

## Câu hỏi nối tiếp

- **Tìm kiếm trên cột đã mã hoá?** Thêm cột HMAC của giá trị để tra bằng nhau.
- **Tích hợp JPA?** `AttributeConverter` mã hoá khi ghi, giải mã khi đọc. Nó không biết id của dòng, nên AAD cần id thì mã hoá ở service.
- **Bẫy:** Nonce cố định vẫn mã hoá và giải mã bình thường nên test không phát hiện được, còn dữ liệu đã lộ dù khoá giữ kỹ.
