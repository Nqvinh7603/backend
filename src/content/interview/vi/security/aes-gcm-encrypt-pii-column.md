---
title: "Mã hoá một cột PII như số CCCD bằng AES trong Java cần chú ý gì?"
level: mid
access: pro
order: 150
subtopic: foundations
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
---

## Trả lời ngắn

Mã hoá cột PII bằng **`AES/GCM/NoPadding`**, mỗi lần một **nonce 12 byte mới**, kèm **AAD** gắn với bảng, cột, ID dòng. Khoá nằm trong **KMS/Vault** (envelope encryption), không nằm trong code hay `application.yml`.

```mermaid
flowchart TD
  P["Số CCCD plaintext"] --> C["AES-GCM encrypt"]
  N["Nonce 12 byte mới"] --> C
  A["AAD: bảng, cột, ID"] --> C
  K["Data key từ KMS"] --> C
  C --> S["keyId + nonce +<br/>ciphertext + tag"]
```

**3 ý phải nói:**

1. **`AES/GCM/NoPadding`** là AEAD: vừa giữ bí mật vừa chống sửa. Không bao giờ `Cipher.getInstance("AES")` vì mặc định là **ECB**.
2. **Nonce 12 byte ngẫu nhiên mới** mỗi lần, lưu cạnh ciphertext; **lặp nonce** là phá GCM. **AAD** chặn việc chép ciphertext sang dòng khác.
3. Khoá trong **KMS/Vault** theo **envelope encryption**, lưu **keyId** cùng dữ liệu để xoay khoá.

## 1. Code mã hoá trông thế nào?

```java
byte[] nonce = new byte[12]; secureRandom.nextBytes(nonce);
Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
c.init(Cipher.ENCRYPT_MODE, dataKey, new GCMParameterSpec(128, nonce));
c.updateAAD(("customer.national_id:" + customerId).getBytes(UTF_8));
byte[] ct = c.doFinal(plain.getBytes(UTF_8));
// lưu: version(1B) | keyId | nonce(12B) | ct+tag  vào cột BYTEA/VARBINARY
```

## 2. Vì sao chọn GCM và AAD?

- **ECB** mã hoá cùng block ra cùng kết quả: lộ mẫu dữ liệu. **CBC** thiếu toàn vẹn, dễ bị padding oracle.
- **AAD** chặn việc copy ciphertext từ dòng của user A sang dòng user B: giải mã fail vì AAD khác.

## 3. Quản lý khoá thế nào?

- **Envelope encryption**: KMS giữ master key (KEK); app dùng data key (DEK) đã được KEK mã hoá; cache DEK trong bộ nhớ có TTL.
- **Lưu `keyId`/version** trong ciphertext để xoay khoá.
- **Kiểm soát quyền gọi KMS decrypt** và audit mỗi lần giải mã.

## 4. Lặp nonce trong GCM nguy hiểm ra sao?

Cùng khoá + cùng nonce cho hai thông điệp → XOR hai ciphertext ra XOR hai plaintext, và kẻ tấn công **khôi phục được khoá xác thực GHASH**, giả mạo được ciphertext. Tránh: nonce ngẫu nhiên 96 bit và giới hạn khoảng **2³² lần mã hoá mỗi khoá** (rồi xoay), hoặc dùng **AES-GCM-SIV** chịu được lặp nonce.

## 5. Tích hợp với JPA và DB cần lưu ý gì?

- Lưu **nhị phân** (hoặc Base64), cột đủ dài.
- Cột đã mã hoá **không index, không `LIKE`, không sort** được; cần **blind index** nếu phải tìm.
- `AttributeConverter` để tích hợp, nhưng đừng để plaintext lọt vào **log, `toString`, cache**.

## Câu hỏi nối tiếp

- **Sao không dùng TDE của database?** TDE chỉ chống lộ đĩa/backup; ai query được vẫn đọc plaintext. Mã hoá tầng ứng dụng chống cả DBA và SQL injection.
- **Có cách nào tốt hơn mã hoá?** Data minimization: không lưu thì khỏi mã hoá; hoặc tokenization.
- **Rủi ro thật nằm ở đâu?** Quản lý khoá và nơi plaintext rò ra (log, lỗi, cache).
- **Đã mã hoá AES-GCM thì tìm khách theo số điện thoại thế nào?** Thêm cột **blind index**: HMAC-SHA256 bằng một khoá index riêng trên giá trị đã chuẩn hoá, có index, chỉ hỗ trợ tìm bằng.
- **Bẫy:** "Mã hoá xong là xong." Thuật toán hiếm khi là điểm yếu; khoá và đường rò plaintext mới là.

::::deep[Blind index: tìm được trên cột đã mã hoá]
```sql
ALTER TABLE customer
  ADD COLUMN phone_enc  BYTEA NOT NULL,   -- keyId | nonce | ciphertext | tag
  ADD COLUMN phone_bidx BYTEA NOT NULL;   -- HMAC-SHA256(indexKey, "+84901234567"), cắt 16 byte
CREATE INDEX idx_customer_phone_bidx ON customer (phone_bidx);
```

- **Chuẩn hoá** trước khi tính (E.164 `+84901234567`): `0901 234 567` và `+84 901234567` phải ra cùng index.
- **Khoá index tách khỏi khoá mã hoá**, cũng nằm trong KMS. **Không dùng SHA-256 trơn**: không gian số điện thoại chỉ khoảng 10⁹, brute force trong vài giây.
- Truy vấn: tính `bidx` từ input → `WHERE phone_bidx = ?` → giải mã các dòng khớp để xác nhận (cắt ngắn có thể va chạm).
- **Rò rỉ**: lộ việc hai dòng cùng giá trị và phân bố tần suất; không tìm theo tiền tố hay khoảng.
- Xoay khoá index phải tính lại cả cột (chạy song song hai cột trong lúc chuyển). AES-SIV (deterministic encryption) lộ đẳng thức y hệt nhưng gộp đọc và tìm vào một ciphertext; blind index tách hai mục đích, xoay khoá linh hoạt hơn.
::::
