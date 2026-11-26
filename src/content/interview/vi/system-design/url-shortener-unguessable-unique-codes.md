---
title: "URL shortener: làm sao để mã không đoán được, mỗi long URL chỉ một mã, và sống sót khi bộ cấp số chết?"
level: senior
access: pro
order: 180
tags: [url-shortener, id-generation, concurrency]
posts: [thiet-ke-url-shortener]
related: [design-url-shortener]
---

## Trả lời ngắn

Giữ bộ đếm tuần tự để đảm bảo không trùng, nhưng đưa số qua một hoán vị có khoá bí mật trên miền cố định (ví dụ mạng Feistel 42 bit) trước khi Base62: hoán vị là song ánh nên vẫn không trùng mà nhìn ngẫu nhiên. Để mỗi URL chỉ một mã, dùng bảng `url_by_hash` với insert có điều kiện theo SHA-256 của URL đã chuẩn hoá; bên thua đọc lại mã đã có. Bộ cấp token range (ZooKeeper) chết thì hầu như không sao, vì mỗi instance còn khoảng số trong RAM.

## Giải thích sâu

**Không đoán được:** số tuần tự `1000001, 1000002` cho mã liền nhau, kẻ xấu quét được toàn bộ link. Feistel network với khoá bí mật biến n thành f(n) trong cùng miền [0, 2⁴²), 2⁴² ≈ 4,4 × 10¹² vẫn vừa 7 ký tự Base62. Không cần lưu bảng ánh xạ, không cần kiểm tra trùng. Muốn bảo mật mạnh hơn thì thêm vài ký tự ngẫu nhiên, đổi lại mã dài hơn.

**Một URL một mã khi đồng thời:**

```sql
INSERT INTO url_by_hash (url_hash, code) VALUES (?, ?)
ON CONFLICT (url_hash) DO NOTHING;   -- Cassandra: IF NOT EXISTS
SELECT code FROM url_by_hash WHERE url_hash = ?;
```

Chuẩn hoá URL trước khi hash (lowercase host, bỏ fragment, sắp query param) để biến thể của cùng URL không ra mã khác. Không dựa vào secondary index trên `long_url` hay "đọc rồi ghi" vì hai request cùng thấy "chưa có". Trade-off: thêm một lần ghi có điều kiện (Paxos nhẹ trong Cassandra) trên đường tạo link, chấp nhận được ở ~116 ghi/s.

**ZooKeeper chết 30 phút:** mỗi instance giữ khoảng 1 triệu số; ở 116 ghi/s toàn hệ thống, một khoảng dùng được hơn 2 giờ. Chỉ instance mới khởi động hoặc vừa dùng hết khoảng là không lấy được range mới. Giảm rủi ro: xin khoảng mới khi còn 20%, cụm ZooKeeper 3–5 node, hoặc thay bằng một bảng counter với `UPDATE ... RETURNING`. Số bị bỏ phí khi instance chết là chấp nhận được.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý ghi điểm: tách hai tính chất: duy nhất (bộ đếm) và khó đoán (hoán vị), thay vì đổi sang random rồi xử lý trùng.
- Nối tiếp: "Link của người dùng khác nhau cho cùng URL có cần chung mã không?" — thường không, vì analytics theo người tạo.
- Nhắc rate limit và quét mã độc cho link được tạo, vì shortener hay bị dùng cho phishing.
- **Hiểu lầm thường gặp:** hash URL rồi cắt 7 ký tự là xong. Cắt ngắn gây trùng, và vẫn cần xử lý đụng độ.
