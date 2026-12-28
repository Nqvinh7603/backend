---
title: "URL shortener: làm sao để mã không đoán được, mỗi long URL chỉ một mã, và sống sót khi bộ cấp số chết?"
level: senior
access: max
order: 540
subtopic: classic-designs
tier: extended
tags: [url-shortener, id-generation, concurrency]
posts: [thiet-ke-url-shortener]
related: [design-url-shortener]
quiz:
  question: "Mã rút gọn sinh từ counter tuần tự nên đoán được. Cách nào giữ mã không trùng mà vẫn khó đoán?"
  options:
    - "Đưa số đếm qua hoán vị có khoá bí mật (Feistel) rồi mới Base62"
    - "Sinh mã ngẫu nhiên, khỏi kiểm trùng vì xác suất trùng bằng 0"
    - "Hash MD5 số đếm rồi cắt lấy 7 ký tự đầu"
    - "Base62 số đếm rồi đảo ngược chuỗi ký tự"
  answer: 0
  why: "Hoán vị là song ánh trên miền cố định nên số khác nhau luôn ra mã khác nhau, mà không có khoá thì không đoán được. Cắt ngắn hash có thể trùng, còn đảo chuỗi vẫn đoán được."
  wrong:
    - "Xác suất trùng nhỏ nhưng không bằng 0, và tăng nhanh theo số mã đã cấp (birthday paradox). Vẫn phải kiểm trùng."
    - "Cắt hash còn 7 ký tự thì hai số đếm khác nhau có thể ra cùng một mã, nên mất tính không trùng."
    - "Đảo chuỗi vẫn không trùng, nhưng ai nhìn vài mã liên tiếp là thấy quy luật và đoán được mã kế."
---

## Trả lời ngắn

Lấy số từ counter tuần tự, đưa qua hoán vị có khoá bí mật (Feistel) rồi đổi sang Base62. Mã không trùng mà nhìn như ngẫu nhiên.

```mermaid
flowchart TD
  N["Bộ đếm: n"] -->|"không trùng"| F["Feistel trên miền cố định,<br/>khoá bí mật"]
  F -->|"song ánh, trông ngẫu nhiên"| B["Base62: 7 ký tự"]
  U["URL đã chuẩn hoá"] -->|"SHA-256"| H["Insert có điều kiện<br/>url_by_hash"]
  H -->|"bên thua"| R["Đọc lại mã đã có"]
```

**3 ý phải nói:**

1. Counter để không trùng, hoán vị để khó đoán.
2. Một URL một mã: insert có điều kiện.
3. Instance giữ sẵn một khoảng số.

## 1. Hoán vị Feistel giấu thứ tự của counter

Base62 của 100000 là `q0U`, của 100001 là `q0V`. Ai cũng thấy quy luật và quét được mọi link.

Hoán vị biến n thành một số khác trong cùng miền, một đổi một, nên hai số khác nhau luôn ra hai mã khác nhau. Không có khoá thì không đoán được mã kế tiếp. Miền 40 bit có khoảng 1,1 nghìn tỷ số, vừa trong 62^7 (khoảng 3,5 nghìn tỷ) mã 7 ký tự.

## 2. Unique constraint khi hai request cùng rút gọn một URL

```sql
INSERT INTO url_by_hash (url_hash, code) VALUES (?, ?)
ON CONFLICT (url_hash) DO NOTHING;
SELECT code FROM url_by_hash WHERE url_hash = ?;  -- bên thua đọc lại mã đã có
```

`url_hash` có unique constraint nên chỉ một `INSERT` thành công. Bên còn lại bỏ mã của mình và trả mã đã lưu. `SELECT` trước rồi mới `INSERT` thì cả hai có thể cùng thấy chưa có. Trước khi hash, chuẩn hoá URL: host viết thường, sắp thứ tự tham số query.

## 3. Xin sẵn 1 triệu số phòng khi bộ cấp số ngừng

Mỗi instance xin sẵn 1 triệu số và tự cấp từ bộ nhớ. Với 100 link mới mỗi giây, khoảng đó dùng được 10.000 giây, hơn 2 giờ. Còn 20% thì xin khoảng mới; 200.000 số đó đủ cho 2.000 giây, khoảng 33 phút. Instance chết thì bỏ luôn số chưa dùng.

## Câu hỏi nối tiếp

- **Lộ khoá thì sao?** Mã tính ngược được về số đếm. Cần chắc hơn thì thêm ký tự ngẫu nhiên.
- **Chống lạm dụng thế nào?** Rate limit và quét link độc, vì link rút gọn hay bị dùng để phishing.
- **Bẫy:** Hash URL rồi cắt 7 ký tự thì hai URL có thể ra cùng một mã. Không kiểm trùng là người dùng tới sai trang.
