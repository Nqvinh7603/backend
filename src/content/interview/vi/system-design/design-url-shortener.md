---
title: "Thiết kế dịch vụ rút gọn link (URL shortener) cho 10 triệu link mới mỗi ngày?"
level: mid
access: pro
order: 510
subtopic: classic-designs
tags: [classic-design, url-shortener, caching]
posts: [thiet-ke-url-shortener, uoc-luong-back-of-the-envelope]
related: [url-shortener-unguessable-unique-codes, estimation-to-design-decisions, back-of-envelope-qps-and-downtime]
quiz:
  question: "URL shortener có lượt đọc gấp ~100 lần ghi, đỉnh ~35K redirect/s. Thành phần nào gánh chính đường đọc?"
  options:
    - "Bộ đếm token range để sinh mã nhanh hơn"
    - "Kafka để xử lý redirect theo kiểu bất đồng bộ"
    - "Redis cache-aside trước kho key-value, cache cả mã không tồn tại"
    - "Ghi analytics đồng bộ vào DB chính mỗi lần redirect"
  answer: 2
  why: "Redirect là đọc `code → long_url`, nên cache-aside trên Redis gánh phần lớn, kể cả mã không tồn tại để chặn dò mã đâm vào DB. Token range chỉ phục vụ đường ghi, Kafka dành cho analytics."
---

## Trả lời ngắn

Hai API: `POST /links` tạo mã, `GET /{code}` redirect. Mã **7 ký tự Base62** sinh từ **bộ đếm cấp theo khoảng** (token range), lưu `code → long_url` trong key-value store, đọc qua **Redis cache-aside**.

```mermaid
flowchart TD
  C["Client"] -->|"POST /links"| T["Cấp mã từ token range"]
  T --> DB["KV store<br/>code → long_url"]
  C -->|"GET /code"| R["Redis cache-aside"]
  R -->|"miss"| DB
  R -->|"302 redirect"| C
```

**3 ý phải nói:**

1. Đọc nặng gấp **~100 lần ghi** (~11,6K/s, đỉnh ~35K/s): **Redis cache-aside** phía trước, cache cả kết quả "không tồn tại".
2. **Token range**: 7 ký tự Base62, không trùng, không gọi mạng mỗi lần sinh mã; đổi lại mã tuần tự nên đoán được.
3. Redirect **302** để mọi click qua server (đếm được, tắt link được); analytics đi **bất đồng bộ qua Kafka**.

## 1. Làm rõ yêu cầu

- **Chức năng**: tạo link, redirect, hết hạn tuỳ chọn, thống kê click.
- **Phi chức năng**: redirect p99 < 50 ms, availability 99,99%, mã không bao giờ trùng.

## 2. Ước lượng

| Đại lượng | Con số |
|---|---|
| Ghi | 10⁷/ngày ≈ 116/s |
| Đọc (100:1) | ≈ 11,6K/s, đỉnh ~35K/s |
| Lưu 4 năm | ≈ 1,46 × 10¹⁰ link × ~500 B ≈ 7,3 TB (chưa nhân replication) |
| Không gian mã | 62⁶ ≈ 5,7 × 10¹⁰ đã đủ; chọn 7 ký tự (3,5 × 10¹²) để dư nhiều |

## 3. Data model và API

```text
POST /links  {longUrl, expiresAt?}  → 201 {code}
GET  /{code}                         → 302 Location: long_url

links(code PK, long_url, user_id, created_at, expires_at)
```

Chỉ truy cập theo khoá, nên Cassandra/DynamoDB hay PostgreSQL chia partition đều được.

## 4. Sinh mã thế nào?

| Cách | Ưu | Nhược |
|---|---|---|
| Ngẫu nhiên | Không đoán được | Có thể trùng, phải insert có điều kiện |
| Hash (MD5 cắt ngắn) | Cùng URL ra cùng mã | Trùng khi cắt ngắn |
| Snowflake | Không trùng, không cần điều phối | ~11 ký tự, đoán được |
| Token range | 7 ký tự, không trùng, không gọi mạng mỗi lần | Tuần tự nên đoán được |

Dùng **Base62** (`a-zA-Z0-9`) thay vì Base64 vì `+` và `/` phải escape trong URL.

## 5. Đường đọc

CDN/edge → service stateless → Redis (TTL ~1 ngày, cache cả kết quả "không tồn tại" hoặc dùng Bloom filter) → DB. Hit rate 90%+ đưa tải DB xuống vài nghìn QPS.

**301 hay 302?** 301 được trình duyệt nhớ: giảm tải, nhưng mất analytics và không tắt link được. 302: mọi click đi qua server.

## Câu hỏi nối tiếp

- **Mã tuần tự bị đoán, sửa sao?** Xáo bộ đếm bằng một phép hoán vị khả nghịch trước khi mã hoá Base62, hoặc dùng mã ngẫu nhiên với insert có điều kiện.
- **Dịch vụ cấp range (ví dụ ZooKeeper) chết thì sao?** Mỗi instance giữ sẵn một range đủ dùng một lúc; mất range đang giữ chỉ bỏ phí vài số.
- **Một link cực nóng?** Thêm cache trong tiến trình (Caffeine) vài giây cho mã đó.
- **Bẫy:** "Cần database quan hệ phức tạp." Đây là bài key-value; mất vài click khi Kafka lỗi là chấp nhận được.

::::deep[Kịch bản trả lời 45 phút]
1. **5 phút** làm rõ yêu cầu: có custom alias không, link hết hạn không, có cần analytics thời gian thực không.
2. **5 phút** ước lượng như bảng trên, chốt 7 ký tự.
3. **10 phút** API, data model, vẽ đường ghi và đường đọc.
4. **15 phút** đào sâu sinh mã (bảng so sánh) và cache (hit rate, cache rỗng, hot link).
5. **10 phút** câu hỏi nối tiếp: đoán mã, range service chết, 301/302, analytics qua Kafka.
::::
