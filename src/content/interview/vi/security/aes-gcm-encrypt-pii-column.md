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

Mã hoá cột dữ liệu cá nhân bằng **`AES/GCM/NoPadding`**, mỗi lần một **nonce 12 byte mới**, khoá để trong **KMS/Vault**, không để trong code hay `application.yml`.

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

## 1. Code mã hoá trông thế nào?

Giống két sắt mỗi lần khoá phải xoay một mã phụ mới (nonce); mã phụ ghi ngay ngoài két, ai thấy cũng được, chỉ chìa chính phải giấu.

```java
byte[] nonce = new byte[12]; random.nextBytes(nonce);       // mới mỗi lần
Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
c.init(ENCRYPT_MODE, key, new GCMParameterSpec(128, nonce));
c.updateAAD(("user:" + id + ":phone").getBytes());          // gắn với đúng dòng, cột
byte[] stored = concat(nonce, c.doFinal(plain));             // lưu nonce cạnh ciphertext
```

## 2. Vì sao GCM và AAD?

- **GCM** vừa giấu nội dung vừa phát hiện bị sửa.
- **AAD** (dữ liệu kèm theo, không mã hoá): chép ciphertext sang dòng khác thì giải mã báo lỗi.

## 3. Quản lý khoá thế nào?

**Envelope encryption**: khoá dữ liệu mã hoá bằng khoá chính trong KMS; mỗi bản ghi lưu `keyId` để biết khoá nào, xoay khoá dần mà không phải giải mã lại tất cả cùng lúc.

## Câu hỏi nối tiếp

- **Tìm kiếm trên cột đã mã hoá?** Thêm cột HMAC của giá trị để tra bằng nhau.
- **Tích hợp JPA?** Dùng `AttributeConverter` mã hoá khi ghi, giải mã khi đọc.
- **Bẫy:** "Dùng nonce cố định cho tiện, miễn giữ khoá kỹ." Cùng khoá và cùng nonce làm lộ dữ liệu, giữ khoá kỹ cũng không bù được.
