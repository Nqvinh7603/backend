---
title: "Read-through, write-through, write-back và write-around khác nhau thế nào?"
level: mid
access: free
order: 150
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
---

## Trả lời ngắn

**Read-through**: cache tự nạp từ DB khi miss. **Write-through**: ghi cache và DB **đồng bộ**. **Write-back**: **chỉ ghi cache**, DB cập nhật theo lô sau. **Write-around**: ghi thẳng DB, **bỏ qua cache**.

```mermaid
flowchart TD
  Q{"Ghi quá nhiều,<br/>chịu mất một ít?"} -->|"có"| WB["Write-back"]
  Q -->|"không"| R{"Đọc lại ngay sau ghi?"}
  R -->|"luôn luôn"| WT["Write-through"]
  R -->|"hiếm khi"| WA["Write-around"]
  R -->|"thỉnh thoảng, mặc định"| CA["Cache-aside, xoá key"]
```

**3 ý phải nói:**

1. **Write-through** ghi cả hai đồng bộ, cache luôn mới nhưng **latency ghi cao**; **write-around** bỏ qua cache, đọc ngay sau ghi sẽ miss.
2. **Write-back** gộp ghi thành lô (bộ đếm like/view, analytics) nhưng **có thể mất dữ liệu** khi cache chết trước lúc flush.
3. Với Redis, mặc định là **cache-aside**; chọn chiến lược theo **tỉ lệ đọc/ghi** và **mức chịu mất dữ liệu**.

## 1. So sánh các chiến lược?

| Chiến lược | Latency ghi | Nhất quán | Rủi ro |
|---|---|---|---|
| Write-through | Cao (2 lần ghi) | Cache luôn mới | Cache chứa cả dữ liệu không ai đọc |
| Write-back | Rất thấp | DB trễ hơn cache | Mất dữ liệu nếu cache chết trước khi flush |
| Write-around | Bằng ghi DB | Đọc ngay sau ghi sẽ miss | Hợp dữ liệu ghi nhiều, ít đọc lại |
| Cache-aside (xoá key) | Bằng ghi DB | Cửa sổ cũ nhỏ | Race giữa reader và writer |

## 2. Redis có làm read-through được không?

Read-through/write-through cần **lớp cache "biết đọc DB"**: Caffeine `LoadingCache`, Hazelcast/Coherence với `MapStore`. **Redis không tự biết đọc DB**, nên với Redis ứng dụng gần như luôn làm **cache-aside**.

## 3. Khi nào write-back đáng giá?

Khi lượng ghi **quá lớn để DB chịu từng lần**: bộ đếm like/view, số liệu analytics, vị trí GPS. Gộp nhiều thay đổi thành **một lần ghi DB mỗi vài giây**.

Đổi lại:

- Chấp nhận **mất một phần dữ liệu khi crash**, hoặc dùng hàng đợi bền (Kafka) thay vì RAM.
- Xử lý **thứ tự và idempotency** khi flush.

## 4. Write-through có làm cache và DB luôn khớp?

**Không.** Ghi DB thành công mà ghi cache lỗi (hoặc ngược lại) thì vẫn lệch: hai lần ghi không nằm trong một transaction. Vì vậy nhiều đội chọn **cache-aside + xoá key + TTL** làm mặc định.

## Câu hỏi nối tiếp

- **Mỗi chiến lược hợp ví dụ nào?** Write-back cho counter, write-around cho log/audit, write-through cho config đọc rất nhiều.
- **Write-back làm sao không mất dữ liệu?** Flush định kỳ + AOF, hoặc đẩy sự kiện vào Kafka để consumer ghi DB.
- **Bẫy:** "Write-through đảm bảo cache và DB luôn khớp." Hai lần ghi không chung transaction nên vẫn có thể lệch.
