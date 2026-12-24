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
    - "Counter token range để sinh mã nhanh hơn"
    - "Kafka để xử lý redirect theo kiểu bất đồng bộ"
    - "Redis cache-aside trước kho key-value, cache cả mã không tồn tại"
    - "Ghi analytics đồng bộ vào DB chính mỗi lần redirect"
  answer: 2
  why: "Redirect là đọc `code → long_url`, nên cache-aside trên Redis gánh phần lớn, kể cả mã không tồn tại để chặn dò mã đâm vào DB. Token range chỉ phục vụ đường ghi, Kafka dành cho analytics."
  wrong:
    - "Đúng là counter sinh mã nhanh, nhưng đó là đường ghi. Redirect chỉ tra `code → long_url`."
    - "Redirect phải trả `Location` ngay trong response, không đẩy qua hàng đợi được. Kafka hợp với analytics."
    - "Thêm một lệnh ghi đồng bộ cho mỗi lượt đọc thì 35K redirect/s thành 35K ghi/s vào DB chính, redirect chậm hẳn."
---

## Trả lời ngắn

Hai API: `POST /links` tạo mã, `GET /{code}` redirect. Mã **7 ký tự Base62** sinh từ **counter cấp theo khoảng**, lưu `code → long_url`, đọc qua **Redis cache-aside**.

```mermaid
flowchart TD
  C["Client"] -->|"POST /links"| T["Cấp mã từ token range"]
  T --> DB["KV store<br/>code → long_url"]
  C -->|"GET /code"| S["Service redirect"]
  S -->|"tìm cache"| R["Redis cache-aside"]
  S -->|"miss: đọc, rồi lưu cache"| DB
  S -->|"302 redirect"| C
```




**3 ý phải nói:**

1. Đọc gấp 100 lần ghi: Redis gánh đọc.
2. Cache cả mã không tồn tại.
3. Redirect 302, analytics qua Kafka.

## 1. Ước lượng

Giống quầy gửi đồ: ghi phiếu thì ít, khách đến hỏi lấy đồ thì nhiều.

| Đại lượng | Con số |
|---|---|
| Ghi | 10⁷/ngày ≈ 116/s |
| Đọc (100:1) | ≈ 11,6K/s, đỉnh ~35K/s |
| 7 ký tự Base62 | 62⁷ ≈ 3,5 × 10¹² mã |

## 2. Sinh mã thế nào?

- **Token range**: mỗi instance xin trước một khoảng số (ví dụ 1–1 triệu), cấp dần không cần gọi mạng, rồi đổi sang **Base62** (`a-zA-Z0-9`).
- Không trùng, nhưng **tuần tự nên đoán được**.

## 3. Đường đọc

CDN → service stateless → **Redis cache-aside** (tìm cache, miss thì đọc DB rồi lưu) → DB. Cache cả kết quả **"không tồn tại"** để kẻ dò mã không đâm vào DB.

**302** thay vì 301: trình duyệt không nhớ, mọi click qua server nên đếm được, tắt link được.

## Câu hỏi nối tiếp

- **Mã bị đoán?** Xáo counter bằng hoán vị có khoá trước khi Base62.
- **Một link cực nóng?** Thêm cache trong tiến trình vài giây.
- **Bẫy:** "Cần database quan hệ phức tạp." Đây là bài key-value.
