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
  why: "Đây là breakdown (stampede) của một hot key: cần gom các lần nạp về một. Jitter chữa avalanche (nhiều key hết hạn cùng lúc), còn cache null và Bloom filter chữa penetration."
  wrong:
    - "Jitter chữa avalanche, khi nhiều key hết hạn cùng lúc. Ở đây chỉ một key, lệch TTL không giảm số request cùng miss."
    - "Cache null dành cho key không có trong DB (penetration). Key trang chủ có dữ liệu thật, chỉ là nghìn request cùng nạp lại."
    - "Bloom filter chỉ chặn key không tồn tại. Key trang chủ có thật nên filter cho qua hết."
---

## Trả lời ngắn

**Avalanche**: nhiều key hết hạn cùng lúc, tải dồn xuống DB. **Breakdown**: **một key cực nóng** hết hạn, nghìn request cùng nạp lại.

```mermaid
flowchart TD
  M["Miss dồn xuống DB"] --> Q{"Nguyên nhân?"}
  Q -->|"nhiều key cùng hết hạn"| A["TTL có jitter"]
  Q -->|"một key nóng hết hạn"| B["Chỉ một request nạp"]
  Q -->|"cả cụm cache sập"| C["Circuit breaker"]
```

**3 ý phải nói:**

1. TTL cộng thêm số ngẫu nhiên để key không hết hạn cùng lúc.
2. Key nóng: chỉ một request nạp lại.
3. Cache sập: giới hạn tải xuống DB.

## 1. Ba hiện tượng khác nhau thế nào?

Giống cả lớp nộp bài cùng một phút (avalanche), hay cả lớp cùng hỏi đúng một câu (breakdown).

| Hiện tượng | Nguyên nhân | Cách chữa |
|---|---|---|
| Avalanche | nhiều key hết hạn cùng lúc | TTL + jitter |
| Breakdown | một key nóng hết hạn | single-flight, làm mới sớm |
| Penetration | hỏi key không tồn tại | cache giá trị rỗng, Bloom filter |

## 2. Chống breakdown thế nào?

Chỉ một request được nạp DB, số còn lại chờ hoặc trả bản cũ.

```text
SET lock:product:42 <token> NX PX 3000   # chỉ một instance được nạp lại
```

Trong một JVM, Caffeine `LoadingCache` đã tự gộp các lần nạp cùng key.

## 3. Redis sập giữa giờ cao điểm thì làm gì?

- Timeout ngắn và circuit breaker để thread không treo.
- Giới hạn số request xuống DB; không cho tất cả "fallback DB".
- Trả bản cũ hoặc mặc định cho chức năng phụ, ưu tiên luồng quan trọng như thanh toán.

## Câu hỏi nối tiếp

- **Warm-up cache sau deploy thế nào?** Nạp trước các key nóng nhất, tăng tải dần.
- **Lock hết hạn trước khi nạp xong?** Request khác nạp trùng; đặt `PX` dài hơn thời gian nạp.
- **Bẫy:** "Thêm replica Redis là chống được avalanche." Key hết hạn đồng loạt thì replica không giúp gì.
