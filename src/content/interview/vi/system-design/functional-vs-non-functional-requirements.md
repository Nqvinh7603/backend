---
title: "Functional và non-functional requirement khác nhau thế nào?"
level: junior
access: free
order: 120
subtopic: approach
tags: [requirements, nfr]
posts: [phong-van-system-design-quy-trinh-va-yeu-cau, pet-project-thuc-hanh, kien-truc-phan-mem-thuc-dung-architectural-driver]
related: [prioritize-nfr-wallet-vs-social-network, system-design-interview-first-10-minutes, architecture-tradeoffs-with-business, avoid-overengineering-ddd-clean]
quiz:
  question: "Yêu cầu nào là non-functional requirement và được viết đúng cách?"
  options:
    - "p99 redirect dưới 100 ms ở 10K QPS"
    - "Người dùng tạo được link ngắn từ một URL dài"
    - "Hệ thống phải thật nhanh và dễ mở rộng"
    - "Người dùng chuyển được tiền giữa hai ví"
  answer: 0
  why: "NFR nói hệ thống làm tốt đến đâu và phải có con số đo được. Thật nhanh, dễ mở rộng là NFR nhưng không đo được; tạo link và chuyển tiền là functional."
  wrong:
    - "Câu này mô tả hệ thống làm gì, tức là functional requirement."
    - "Đúng là NFR, nhưng thật nhanh và dễ mở rộng không có con số nên không kiểm được đã đạt hay chưa."
    - "Chuyển tiền là một tính năng người dùng thực hiện, nên là functional. Nó không nói hệ thống làm tốt đến đâu."
---

## Trả lời ngắn

**Functional requirement** mô tả hệ thống **làm gì**; **non-functional requirement** (NFR) mô tả làm **tốt đến đâu**. Functional quyết định **API và data model**, NFR quyết định **kiến trúc**, và NFR phải **đo được**.

```mermaid
flowchart TD
  R["Yêu cầu"] --> F["Functional: làm gì?"]
  R --> N["NFR: tốt đến đâu?"]
  F --> A["API, data model"]
  N --> K["Kiến trúc: cache,<br/>replication, queue"]
  N -->|"phải đo được"| M["p99 dưới 50 ms,<br/>99,99%"]
```




**3 ý phải nói:**

1. Functional: làm gì.
2. NFR: tốt đến đâu, có con số.
3. NFR thêm sau thường phải làm lại.

## 1. Hai loại khác nhau thế nào?

Giống mua xe: "chở được 5 người" là chức năng, "0–100 km/h trong 8 giây" là chất lượng.

| | Functional | Non-functional |
|---|---|---|
| Câu hỏi | Làm gì? | Tốt đến đâu? |
| Ví dụ | Tạo link ngắn, chuyển tiền | p99 < 100 ms ở 10K QPS |
| Ảnh hưởng | API, data model | Cache, replication, queue |

## 2. Biến NFR mơ hồ thành đo được?

- "Phải nhanh" → "**p95 < 200 ms ở 500 RPS**".
- "Luôn chạy" → "**99,95%/tháng**".

"Thật nhanh, dễ mở rộng" là NFR nhưng **không đo được**, nên không review hay load test được.

## 3. Ví dụ thiếu NFR

API chuyển tiền luôn trả 200 nhưng thỉnh thoảng **trừ tiền hai lần**. Chức năng đúng, nhưng thiếu NFR về **idempotency**: gửi lại phải cho cùng kết quả.

## Câu hỏi nối tiếp

- **NFR nào quan trọng nhất?** Xếp hạng và giải thích, đừng liệt kê ngang hàng.
- **NFR xung đột?** Nói rõ hy sinh cái nào, ví dụ consistency hay availability.
- **Bẫy:** "NFR là phần phụ làm sau." Thêm idempotency sau thường phải làm lại kiến trúc.
