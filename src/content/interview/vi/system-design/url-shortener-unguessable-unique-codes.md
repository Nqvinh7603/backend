---
title: "URL shortener: làm sao để mã không đoán được, mỗi long URL chỉ một mã, và sống sót khi bộ cấp số chết?"
level: senior
access: pro
order: 540
subtopic: classic-designs
tags: [url-shortener, id-generation, concurrency]
posts: [thiet-ke-url-shortener]
related: [design-url-shortener]
quiz:
  question: "Mã rút gọn sinh từ bộ đếm tuần tự nên đoán được. Cách nào giữ mã không trùng mà vẫn khó đoán?"
  options:
    - "Đưa số đếm qua hoán vị có khoá bí mật (Feistel) rồi mới Base62"
    - "Sinh mã ngẫu nhiên, khỏi kiểm trùng vì xác suất trùng bằng 0"
    - "Hash MD5 số đếm rồi cắt lấy 7 ký tự đầu"
    - "Base62 số đếm rồi đảo ngược chuỗi ký tự"
  answer: 0
  why: "Hoán vị là song ánh trên miền cố định nên số khác nhau luôn ra mã khác nhau, mà không có khoá thì không đoán được. Cắt ngắn hash có thể trùng, còn đảo chuỗi vẫn đoán được."
---

## Trả lời ngắn

Giữ **bộ đếm tuần tự** để không trùng, nhưng đưa số qua **hoán vị có khoá bí mật** trên miền cố định (ví dụ **mạng Feistel**) trước khi Base62: song ánh nên vẫn không trùng mà trông ngẫu nhiên. Mỗi URL một mã nhờ **insert có điều kiện** theo hash URL đã chuẩn hoá.

```mermaid
flowchart TD
  N["Bộ đếm: n"] -->|"không trùng"| F["Feistel trên miền cố định,<br/>khoá bí mật"]
  F -->|"song ánh, trông ngẫu nhiên"| B["Base62: 7 ký tự"]
  U["URL đã chuẩn hoá"] -->|"SHA-256"| H["Insert có điều kiện<br/>url_by_hash"]
  H -->|"bên thua"| R["Đọc lại mã đã có"]
```

**3 ý phải nói:**

1. Tách hai tính chất: **duy nhất** (bộ đếm) và **khó đoán** (hoán vị); miền hoán vị phải nằm gọn trong **không gian mã** (7 ký tự Base62 ≈ 3,5 × 10¹²), không cần bảng ánh xạ.
2. Một URL một mã: bảng `url_by_hash` với **insert có điều kiện** theo SHA-256 của URL đã chuẩn hoá; không "đọc rồi ghi".
3. ZooKeeper chết hầu như không sao: mỗi instance giữ **khoảng số trong RAM** (~1 triệu số, dùng hơn 2 giờ), xin khoảng mới khi còn 20%.

## 1. Vì sao mã tuần tự nguy hiểm, và hoán vị sửa thế nào?

- `1000001, 1000002` cho mã liền nhau: kẻ xấu **quét được toàn bộ link**.
- Feistel với khoá bí mật biến n thành f(n) trong cùng miền [0, 2⁴²).
- 2⁴² ≈ 4,4 × 10¹² vẫn vừa **7 ký tự Base62**.
- **Không cần** lưu bảng ánh xạ, **không cần** kiểm tra trùng.

## 2. Một URL một mã khi nhiều request đồng thời?

```sql
INSERT INTO url_by_hash (url_hash, code) VALUES (?, ?)
ON CONFLICT (url_hash) DO NOTHING;   -- Cassandra: IF NOT EXISTS
SELECT code FROM url_by_hash WHERE url_hash = ?;  -- bên thua đọc lại mã đã có
```

- **Chuẩn hoá URL** trước khi hash: lowercase host, bỏ fragment, sắp query param.
- Không dựa vào secondary index trên `long_url` hay "đọc rồi ghi": hai request cùng thấy "chưa có".
- Trade-off: thêm một lần ghi có điều kiện trên đường tạo link, chấp nhận được ở ~116 ghi/s.

## 3. ZooKeeper chết 30 phút thì sao?

- Mỗi instance giữ khoảng **1 triệu số**; ở 116 ghi/s toàn hệ thống, một khoảng dùng **hơn 2 giờ**.
- Chỉ instance mới khởi động hoặc vừa dùng hết khoảng là không lấy được range mới.
- Giảm rủi ro: **xin khoảng mới khi còn 20%**, cụm ZooKeeper 3–5 node, hoặc bảng counter với `UPDATE ... RETURNING`.

## Câu hỏi nối tiếp

- **Người dùng khác nhau rút gọn cùng URL có cần chung mã?** Thường không, vì analytics theo người tạo.
- **Rủi ro lạm dụng?** Rate limit và quét mã độc cho link mới, vì shortener hay bị dùng cho phishing.
- **Bẫy:** "Hash URL rồi cắt 7 ký tự là xong." Cắt ngắn gây trùng, và vẫn phải xử lý đụng độ.

::::deep[Mạnh hơn hoán vị, và số bị bỏ phí]
Hoán vị có khoá chỉ khó đoán khi khoá còn bí mật; lộ khoá là đảo ngược được. Muốn bảo mật mạnh hơn thì thêm vài ký tự ngẫu nhiên vào mã, đổi lại mã dài hơn. Về range: khi instance chết, phần còn lại của khoảng nó đang giữ bị bỏ phí; với không gian 4,4 × 10¹² số, mất vài triệu số là không đáng kể. Trong Cassandra, insert có điều kiện dùng lightweight transaction (Paxos), chậm hơn ghi thường nhưng ổn ở tốc độ tạo link này.
::::
