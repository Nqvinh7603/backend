---
title: "Thiết kế dịch vụ rút gọn link (URL shortener) cho 10 triệu link mới mỗi ngày?"
level: mid
access: pro
order: 170
tags: [classic-design, url-shortener, caching]
posts: [thiet-ke-url-shortener, uoc-luong-back-of-the-envelope]
related: [url-shortener-unguessable-unique-codes, estimation-to-design-decisions, back-of-envelope-qps-and-downtime]
---

## Trả lời ngắn

Hai API: `POST /links` tạo mã, `GET /{code}` redirect. Mã 7 ký tự Base62 sinh từ bộ đếm phân phối theo khoảng (token range), lưu `code → long_url` trong một key-value store. Đường đọc nặng gấp ~100 lần đường ghi nên đặt Redis cache-aside phía trước, redirect 302 để vẫn đếm được click, analytics gửi bất đồng bộ qua Kafka.

## Giải thích sâu

**Yêu cầu:** tạo link, redirect, hết hạn tuỳ chọn, thống kê click. NFR: redirect p99 < 50 ms, 99,99%, mã không trùng.

**Ước lượng:** 10⁷ ghi/ngày ≈ 116 ghi/s; đọc 100:1 ≈ 11,6K/s, đỉnh ~35K/s. 4 năm ≈ 1,46 × 10¹⁰ link × ~500 B ≈ 7,3 TB (chưa nhân replication). 62⁶ ≈ 5,7 × 10¹⁰ đã đủ, chọn 7 ký tự (3,5 × 10¹²) để dư rất nhiều.

**Data model:** `links(code PK, long_url, user_id, created_at, expires_at)`. Truy cập chỉ theo khoá nên Cassandra/DynamoDB hoặc Postgres partition đều được.

**Sinh mã:**

| Cách | Ưu | Nhược |
|---|---|---|
| Ngẫu nhiên | Không đoán được | Trùng, phải insert có điều kiện |
| Hash (MD5 cắt) | Cùng URL ra cùng mã | Trùng khi cắt ngắn |
| Snowflake | Không trùng, không điều phối | ~11 ký tự, đoán được |
| Token range | 7 ký tự, không trùng, không gọi mạng mỗi lần | Tuần tự nên đoán được |

Base62 (`a-zA-Z0-9`) thay vì Base64 vì `+` và `/` phải escape trong URL.

**Đường đọc:** CDN/edge → service stateless → Redis (TTL ~1 ngày, cache cả kết quả "không tồn tại" hoặc Bloom filter) → DB. Hit rate 90%+ đưa DB xuống vài nghìn QPS.

**301 hay 302:** 301 trình duyệt nhớ, giảm tải nhưng mất analytics và không tắt link được; 302 mọi click qua server.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Mã tuần tự bị đoán, sửa sao?" và "ZooKeeper cấp range chết thì sao?".
- Ý ghi điểm: ghi analytics không nằm trên đường redirect; mất vài click khi Kafka lỗi chấp nhận được.
- Hot link: thêm cache trong tiến trình (Caffeine) vài giây cho mã cực nóng.
- **Hiểu lầm thường gặp:** cần database quan hệ phức tạp. Đây là bài toán key-value thuần, khó nằm ở sinh mã và đường đọc.
