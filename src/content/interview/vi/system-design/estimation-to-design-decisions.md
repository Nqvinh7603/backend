---
status: hidden
title: "Ước lượng xong 30K QPS đọc, bạn ra quyết định thiết kế gì tiếp theo?"
level: senior
access: pro
order: 330
subtopic: estimation
tier: extended
tags: [estimation, caching, scalability]
posts: [uoc-luong-back-of-the-envelope]
related: [back-of-envelope-qps-and-downtime, littles-law-capacity-estimation, design-url-shortener]
quiz:
  question: "Ước lượng ra 30K QPS đọc, và cache đạt hit rate ~95%. DB thật sự phải chịu khoảng bao nhiêu QPS đọc?"
  options:
    - "30K QPS, vì cache không làm giảm tải đọc"
    - "Khoảng 28,5K QPS"
    - "Khoảng 15K QPS"
    - "Khoảng 1,5K QPS"
  answer: 3
  why: "Chỉ phần miss đi xuống DB: 5% × 30K = 1,5K QPS, vừa sức một DB có read replica. Nhầm 95% là phần đi xuống DB sẽ ra 28,5K và dẫn tới shard không cần thiết."
  wrong:
    - "Request trúng cache được trả ngay từ cache, không xuống DB. Đó chính là tác dụng của cache."
    - "28,5K là 95% của 30K, tức phần trúng cache. Phần xuống DB là 5% còn lại."
    - "15K ứng với hit rate 50%. Hit rate 95% thì chỉ 5% request bị miss."
---

## Trả lời ngắn

Con số chỉ có ý nghĩa khi **đổi được thiết kế**. 30K QPS đọc vượt sức một DB, nên cần **cache** hit rate ~95% để DB còn **~1,5K QPS**.

```mermaid
flowchart TD
  A["30K QPS đọc"] -->|"vượt một DB"| B["Cache, hit rate 95%"]
  B --> C["DB còn ~1,5K QPS"]
  C --> D["1 primary, 2 replica"]
  A -->|"nhiều instance"| E["App stateless sau LB"]
```




**3 ý phải nói:**

1. Mỗi con số dẫn tới một quyết định.
2. DB chỉ chịu phần miss.
3. Thừa cho thứ khó đổi, sát cho thứ co giãn.

## 1. Từ con số ra quyết định thế nào?

Giống tính số khách dự tiệc: 30 người thì nấu ở nhà, 300 người thì thuê nhà hàng.

| Con số | Hệ quả |
|---|---|
| 30K đọc, 300 ghi QPS | Read-heavy → tối ưu đường đọc |
| Hit rate 95% | DB chịu **5% × 30K = 1,5K QPS** |
| 1,5K QPS | Một primary + 2 replica, chưa cần shard |

Nhầm 95% là phần xuống DB sẽ ra 28,5K và **shard không cần thiết**.

## 2. Ước lượng thừa hay sát?

- **Thừa** cho thứ khó đổi: số partition Kafka, độ dài ID, khoá shard.
- **Sát** cho thứ co giãn được: số instance, cỡ cache.

## 3. Kiểm tra chéo bằng Little's Law

```text
đồng thời = QPS × thời gian xử lý
1,5K QPS miss × 20 ms = 30 connection DB
```

## Câu hỏi nối tiếp

- **Cache chết thì sao?** 30K QPS dội thẳng DB; cần giới hạn tải, warm-up.
- **Từ 90% lên 95% hit rate?** Miss giảm từ 10% xuống 5%: tải DB giảm một nửa.
- **Bẫy:** "QPS lớn thì phải microservices." Quy mô chủ yếu giải bằng cache, replica, stateless.
