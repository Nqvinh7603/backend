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
  question: "URL shortener có lượt đọc gấp ~100 lần ghi, đỉnh ~35K redirect/s. Thành phần nào phục vụ phần lớn lượt đọc?"
  options:
    - "Counter token range để sinh mã nhanh hơn"
    - "Kafka để xử lý redirect theo kiểu bất đồng bộ"
    - "Redis cache-aside trước kho key-value, cache cả mã không tồn tại"
    - "Ghi analytics đồng bộ vào DB chính mỗi lần redirect"
  answer: 2
  why: "Redirect là đọc `code → long_url`, nên cache-aside trên Redis phục vụ phần lớn, và lưu cả mã không tồn tại để request dò mã không xuống DB. Token range chỉ phục vụ đường ghi, Kafka dành cho analytics."
  wrong:
    - "Đúng là counter sinh mã nhanh, nhưng đó là đường ghi. Redirect chỉ tra `code → long_url`."
    - "Redirect phải trả `Location` ngay trong response, không đẩy qua hàng đợi được. Kafka hợp với analytics."
    - "Thêm một lệnh ghi đồng bộ cho mỗi lượt đọc thì 35K redirect/s thành 35K ghi/s vào DB chính, redirect chậm hẳn."
---

## Trả lời ngắn

`POST /links` tạo mã 7 ký tự Base62 từ token range, `GET /{code}` redirect. Cặp `code → long_url` nằm trong kho key-value, đọc qua Redis cache-aside.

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

## 1. Ước lượng 116 lượt ghi/s và 35K lượt đọc/s

Mỗi link tạo một lần nhưng có thể được bấm cả trăm lần, nên tính riêng hai đường. 10 triệu link mỗi ngày là khoảng 116 lượt ghi mỗi giây. Đọc gấp 100 lần là khoảng 11,6K, đỉnh gấp 3 thì khoảng 35K.

Bảy ký tự Base62 cho 62⁷ ≈ 3,5 × 10¹² mã, dùng 10 triệu mã một ngày thì hơn 900 năm mới hết.

## 2. Token range sinh mã không trùng

Mỗi instance xin trước một khoảng số, ví dụ từ 1 tới 1.000.000, rồi tự cấp dần trong bộ nhớ. Đổi mỗi số sang Base62 (`a-zA-Z0-9`) là ra mã. Các khoảng khác nhau nên mã không trùng, và không phải hỏi counter chung cho từng link.

Mã đi theo thứ tự nên đoán được mã kế tiếp.

## 3. Redirect 302 đọc qua Redis cache-aside

Service tìm `code` trong Redis, không có thì đọc kho key-value rồi cất lại. Mã không tồn tại cũng cất với TTL ngắn, để các lượt gọi lặp lại mã sai không xuống DB.

Chọn 302 vì trình duyệt mặc định không nhớ nó. Mọi lượt bấm đều qua server, nên đếm và tắt link được. Với 301, lần sau trình duyệt có thể đi thẳng tới đích. Lượt bấm được đẩy vào Kafka để thống kê sau.

## Câu hỏi nối tiếp

- **Làm sao để mã khó đoán?** Xáo counter bằng một hoán vị có khoá trước khi đổi sang Base62.
- **Một link được bấm quá nhiều thì sao?** Thêm cache vài giây trong bộ nhớ của service, trước Redis.
- **Bẫy:** Vẽ nhiều bảng quan hệ và join là đi lạc. Đường đọc chỉ tra một key, kho key-value là đủ.
