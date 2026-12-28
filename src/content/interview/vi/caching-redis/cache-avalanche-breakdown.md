---
title: "Cache avalanche, cache breakdown (hot key hết hạn) là gì và xử lý thế nào?"
level: mid
access: pro
order: 320
subtopic: cache-failures
tags: [cache-avalanche, cache-stampede, resilience]
posts: [su-co-cache-avalanche-breakdown-penetration]
related: [cache-penetration-bloom-filter, redis-ttl-expiration-eviction, multi-level-cache-local-redis]
quiz:
  question: "Một key trang chủ cực nóng hết hạn, hàng nghìn request cùng miss và cùng query DB. Cách xử lý đúng trọng tâm nhất là gì?"
  options:
    - "Chỉ một request nạp lại (single-flight hoặc lock), số còn lại chờ hoặc trả bản cũ"
    - "Thêm jitter vào TTL để các key hết hạn lệch nhau"
    - "Cache giá trị null với TTL ngắn để chặn miss lặp lại"
    - "Đặt Bloom filter trước cache để chặn request xuống DB"
  answer: 0
  why: "Đây là breakdown (stampede) của một hot key: cần gom các lần nạp về một. Jitter dùng cho avalanche (nhiều key hết hạn cùng lúc), còn cache null và Bloom filter dùng cho penetration."
  wrong:
    - "Jitter dùng cho avalanche, khi nhiều key hết hạn cùng lúc. Ở đây chỉ một key, lệch TTL không giảm số request cùng miss."
    - "Cache null dành cho key không có trong DB (penetration). Key trang chủ có dữ liệu thật, chỉ là nghìn request cùng nạp lại."
    - "Bloom filter chỉ chặn key không tồn tại. Key trang chủ có thật nên filter cho qua hết."
---

## Trả lời ngắn

Avalanche: nhiều key hết hạn cùng lúc, tải dồn xuống DB. Breakdown: một key rất nóng hết hạn, nghìn request cùng nạp lại.

```mermaid
flowchart TD
  M["Miss dồn xuống DB"] --> Q{"Nguyên nhân?"}
  Q -->|"nhiều key cùng hết hạn"| A["TTL có jitter"]
  Q -->|"một key nóng hết hạn"| B["Chỉ một request nạp"]
  Q -->|"cả cụm cache sập"| C["Circuit breaker"]
```

**3 ý phải nói:**

1. TTL cộng thêm số ngẫu nhiên.
2. Key nóng: chỉ một request nạp lại.
3. Cache sập: giới hạn tải xuống DB.

## 1. Cache avalanche: jitter cho TTL

Lúc 2:00 một job nạp 10.000 sản phẩm vào Redis, key nào cũng để TTL một giờ. Tới 3:00 tất cả hết hạn, mọi lượt đọc sản phẩm rơi xuống DB. Đó là avalanche.

Cách chữa là cộng thêm một số ngẫu nhiên (jitter) vào TTL, ví dụ 0–600 giây. Các key sẽ hết hạn rải trong mười phút, khoảng 17 key mỗi giây.

## 2. Cache breakdown: chỉ một request nạp lại

Key trang chủ 2.000 lượt đọc/giây hết hạn, nạp lại mất 300 ms. Trong lúc đó chừng 600 request cùng miss và chạy cùng một query. Đó là breakdown, hay stampede. Jitter vô ích vì chỉ có một key.

Cho đúng một request nạp lại, số còn lại chờ hoặc nhận bản cũ:

```text
SET lock:product:42 <token> NX PX 3000   # chỉ một instance được nạp lại
```

Trong một JVM, Caffeine `LoadingCache` đã tự gộp các lần nạp cùng key. Muốn có bản cũ để trả thì làm mới key trước hạn.

Còn hỏi key không có cả trong DB là [penetration](https://steelreed.com/interview/caching-redis/cache-penetration-bloom-filter/), chữa bằng cache giá trị rỗng hoặc Bloom filter.

## 3. Redis sập: timeout và circuit breaker

Dồn hết request sang DB thì DB sập theo. Đặt timeout ngắn và circuit breaker để thread không treo, rồi giới hạn số request được xuống DB. Ưu tiên luồng như thanh toán, chức năng phụ thì trả bản cũ hoặc giá trị mặc định.

## Câu hỏi nối tiếp

- **Sau deploy cache trống thì sao?** Nạp trước các key nóng nhất rồi tăng tải dần.
- **Lock hết hạn trước khi nạp xong?** Request khác sẽ nạp trùng. Đặt `PX` dài hơn thời gian nạp.
- **Bẫy:** Thêm replica Redis để chống avalanche. Key hết hạn thì replica cũng mất key đó, DB vẫn chịu hết tải.
