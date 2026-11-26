---
title: "Thiết kế lưu số điện thoại khách hàng đã mã hoá mà vẫn tìm kiếm được thế nào?"
level: senior
access: pro
order: 210
tags: [encryption, blind-index, pii, kms]
posts: [luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan]
related: [aes-gcm-encrypt-pii-column, webhook-replay-protection-secret-rotation]
---

## Trả lời ngắn

Mã hoá ở tầng ứng dụng bằng AES-GCM với envelope encryption, và thêm một cột blind index: HMAC-SHA256 bằng một khoá index riêng trên giá trị đã chuẩn hoá, có index, để tìm theo đẳng thức. Ciphertext không tìm được vì mỗi lần mã hoá có nonce khác nhau; blind index cho kết quả tất định nhưng không đảo ngược được nếu không có khoá. Chỉ hỗ trợ tìm bằng, không tìm theo tiền tố hay khoảng.

## Giải thích sâu

### Lược đồ

```sql
ALTER TABLE customer
  ADD COLUMN phone_enc  BYTEA NOT NULL,   -- keyId | nonce | ciphertext | tag
  ADD COLUMN phone_bidx BYTEA NOT NULL;   -- HMAC-SHA256(indexKey, "+84901234567"), cắt 16 byte
CREATE INDEX idx_customer_phone_bidx ON customer (phone_bidx);
```

- **Chuẩn hoá** trước khi tính: E.164 (`+84901234567`), bỏ khoảng trắng — `0901 234 567` và `+84 901234567` phải ra cùng index.
- **Khoá index tách khỏi khoá mã hoá**, cũng nằm trong KMS. Không dùng SHA-256 trơn: không gian số điện thoại chỉ khoảng 10⁹, brute force trong vài giây.
- AAD của ciphertext gồm ID khách và tên cột.
- Truy vấn: tính `bidx` từ input → `WHERE phone_bidx = ?` → giải mã các dòng khớp để xác nhận (cắt ngắn có thể va chạm).

### Rò rỉ cần nói rõ

Blind index lộ việc hai dòng có cùng giá trị và phân bố tần suất. Cắt ngắn index (ví dụ 32–64 bit) tạo va chạm có chủ đích để giảm rò rỉ, đổi lại phải lọc lại sau giải mã. Cần tìm theo 4 số cuối thì tạo blind index riêng cho phần đó và chấp nhận rò rỉ lớn hơn.

### Vận hành

- Xoay KEK: chỉ mã hoá lại DEK. Xoay khoá index: phải tính lại toàn bộ cột `bidx` (có thể chạy song song hai cột trong lúc chuyển).
- Bổ sung: mã hoá đĩa/backup ở DB, che số khi hiển thị (`090****567`), audit mỗi lần giải mã, giới hạn quyền gọi KMS decrypt.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Sao không dùng deterministic encryption (AES-SIV)?" → được, nhưng lộ đẳng thức y hệt và ciphertext dùng cho cả đọc lẫn tìm; blind index tách hai mục đích, xoay khoá linh hoạt hơn.
- Ý ghi điểm: luôn nêu rõ mô hình đe doạ — chống ai (lộ backup, DBA, SQL injection) và chấp nhận rò rỉ gì.
- Nhắc lựa chọn thay thế: tokenization qua vault dịch vụ riêng, hoặc chỉ lưu hash nếu không cần đọc lại.
- **Hiểu lầm thường gặp:** "Băm số điện thoại bằng SHA-256 là đủ ẩn danh" — không gian giá trị nhỏ, đảo ngược trong vài giây.
