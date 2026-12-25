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

Giữ **counter tuần tự** để không trùng, rồi đưa số qua **hoán vị có khoá bí mật** (**Feistel**) trước khi Base62: mã khác nhau mà trông ngẫu nhiên.

```mermaid
flowchart TD
  N["Bộ đếm: n"] -->|"không trùng"| F["Feistel trên miền cố định,<br/>khoá bí mật"]
  F -->|"song ánh, trông ngẫu nhiên"| B["Base62: 7 ký tự"]
  U["URL đã chuẩn hoá"] -->|"SHA-256"| H["Insert có điều kiện<br/>url_by_hash"]
  H -->|"bên thua"| R["Đọc lại mã đã có"]
```




**3 ý phải nói:**

1. Counter cho duy nhất, hoán vị cho khó đoán.
2. Một URL một mã: insert có điều kiện.
3. Instance giữ sẵn khoảng số.

## 1. Vì sao mã tuần tự nguy hiểm?

Giống số phòng khách sạn: biết phòng 101 thì đoán được 102. Mã liền nhau cho kẻ xấu **quét được toàn bộ link**.

**Hoán vị** biến n thành f(n) trong cùng miền, một đổi một: số khác nhau **luôn ra mã khác nhau**, không cần kiểm trùng; không có khoá thì không đoán được. Hash rồi cắt 7 ký tự thì **có thể trùng**.

## 2. Một URL một mã khi nhiều request đồng thời?

```sql
INSERT INTO url_by_hash (url_hash, code) VALUES (?, ?)
ON CONFLICT (url_hash) DO NOTHING;
SELECT code FROM url_by_hash WHERE url_hash = ?;  -- bên thua đọc lại mã đã có
```

Normalize URL trước khi hash (lowercase host, sắp query). Không "đọc rồi ghi": hai request cùng thấy "chưa có".

## 3. Bộ cấp số chết 30 phút?

Mỗi instance giữ sẵn **~1 triệu số**, đủ dùng hơn 2 giờ; xin khoảng mới khi còn 20%.

## Câu hỏi nối tiếp

- **Lộ khoá thì sao?** Đảo ngược được; cần mạnh hơn thì thêm vài ký tự ngẫu nhiên.
- **Rủi ro lạm dụng?** Rate limit và quét link độc, vì shortener hay bị dùng cho phishing.
- **Bẫy:** "Hash URL rồi cắt 7 ký tự là xong." Cắt ngắn gây trùng.
