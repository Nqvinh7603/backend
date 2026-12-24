---
title: "Read-through, write-through, write-back và write-around khác nhau thế nào?"
level: mid
access: pro
order: 170
subtopic: cache-basics
tags: [write-through, write-back, cache-patterns]
posts: [cache-aside-va-invalidation]
related: [cache-aside-pattern, cache-invalidation-delete-vs-update, redis-counters-at-scale]
quiz:
  question: "Hệ thống đếm lượt xem ghi rất nhiều và chấp nhận mất vài giây số liệu nếu cache chết. Chiến lược ghi nào hợp nhất?"
  options:
    - "Write-back: ghi vào cache, flush xuống DB theo lô"
    - "Write-through: ghi cache và DB đồng bộ mỗi lần"
    - "Write-around: ghi thẳng DB, bỏ qua cache"
    - "Read-through: cache tự nạp từ DB khi miss"
  answer: 0
  why: "Write-back gộp nhiều lần ghi thành lô, đổi lại có thể mất phần chưa flush, hợp với đếm view. Write-through vẫn ghi DB mỗi lần nên không giảm tải ghi, còn read-through là chiến lược đọc."
  wrong:
    - "Write-through vẫn ghi DB ở mỗi lượt xem, nên DB gánh nguyên tải ghi. Nó hợp khi không được mất dữ liệu."
    - "Write-around đẩy mọi lượt xem thẳng xuống DB, đúng cái tải ghi đang muốn tránh."
    - "Read-through là chiến lược đọc: nó nói cache nạp dữ liệu thế nào khi miss, không nói gì về cách ghi."
---

## Trả lời ngắn

**Write-through**: ghi cache và DB **cùng lúc**. **Write-back**: **chỉ ghi cache**, DB cập nhật theo lô sau. **Write-around**: ghi thẳng DB, **bỏ qua cache**. **Read-through**: cache tự nạp từ DB khi miss.

```mermaid
flowchart TD
  Q{"Ghi rất nhiều,<br/>chịu mất một ít?"} -->|"có"| WB["Write-back"]
  Q -->|"không"| R{"Đọc lại ngay sau ghi?"}
  R -->|"luôn luôn"| WT["Write-through"]
  R -->|"hiếm khi"| WA["Write-around"]
  R -->|"mặc định"| CA["Cache-aside, xoá key"]
```

**3 ý phải nói:**

1. Write-back nhanh nhất nhưng có thể mất dữ liệu.
2. Write-through vẫn có thể lệch DB.
3. Với Redis, mặc định là cache-aside.

## 1. Các chiến lược khác nhau thế nào?

Giống ghi chép ở quán: ghi sổ cái ngay mỗi đơn (write-through), ghi giấy nháp rồi cuối ngày mới chép (write-back), hay chỉ ghi sổ cái (write-around).

| Chiến lược | Tốc độ ghi | Rủi ro |
|---|---|---|
| Write-through | chậm (2 lần ghi) | cache chứa cả dữ liệu không ai đọc |
| Write-back | rất nhanh | mất dữ liệu nếu cache chết trước khi đẩy xuống DB |
| Write-around | bằng ghi DB | đọc ngay sau ghi sẽ miss |

## 2. Khi nào write-back đáng giá?

Khi lượng ghi quá lớn để DB chịu từng lần: đếm like/view, số liệu analytics. Gộp nhiều thay đổi thành một lần ghi DB mỗi vài giây; muốn không mất thì đẩy qua hàng đợi bền như Kafka.

## 3. Redis có tự làm read-through không?

Không, Redis không biết đọc DB. Read-through cần thư viện như Caffeine `LoadingCache`; với Redis, ứng dụng làm cache-aside.

## Câu hỏi nối tiếp

- **Ví dụ cho từng chiến lược?** Write-back cho counter, write-around cho log, write-through cho cấu hình đọc rất nhiều.
- **Write-back làm sao không mất dữ liệu?** Đẩy sự kiện vào Kafka để consumer ghi DB.
- **Bẫy:** "Write-through đảm bảo cache và DB luôn khớp." Hai lần ghi không chung transaction nên vẫn có thể lệch.
