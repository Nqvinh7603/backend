---
title: "Cache-aside hoạt động thế nào và vì sao cache hit rate quan trọng?"
level: junior
access: free
order: 120
subtopic: cache-basics
tags: [cache-aside, hit-rate]
posts: [cache-aside-va-invalidation]
related: [cache-write-strategies, cache-invalidation-delete-vs-update, cache-db-consistency-race, spring-cache-cacheable-redis]
quiz:
  question: "Một service nhận 10.000 QPS đọc qua cache-aside. Hit rate tụt từ 99% xuống 95%. Tải đọc dồn xuống DB thay đổi thế nào?"
  options:
    - "Tăng khoảng 4%, vì hit rate chỉ giảm 4 điểm"
    - "Không đổi, vì DB chỉ gánh tải ghi"
    - "Tăng gấp 5, từ khoảng 100 lên 500 QPS"
    - "Tăng gấp đôi, vì miss phải đọc DB rồi ghi cache"
  answer: 2
  why: "Tải DB = QPS × (1 − hit rate): 10.000 × 1% = 100 lên 10.000 × 5% = 500. Hit rate giảm vài điểm nghe nhỏ, nhưng phần miss tăng gấp 5."
---

## Trả lời ngắn

Với **cache-aside**, **ứng dụng tự quản cache**: đọc thì hỏi cache trước, miss thì đọc DB rồi ghi vào cache kèm TTL; ghi thì cập nhật DB rồi **xoá key**. **Hit rate** quyết định DB còn gánh bao nhiêu tải.

```mermaid
flowchart TD
  R["Request đọc"] --> C{"Có trong cache?"}
  C -->|"hit"| H["Trả ngay"]
  C -->|"miss"| D["Đọc DB"]
  D --> S["SET key kèm TTL"]
  W["Request ghi"] -->|"update DB"| X["Xoá key"]
```

**3 ý phải nói:**

1. Đọc: **cache → miss → DB → SET kèm TTL**; ghi: **DB trước, rồi xoá key**.
2. **DB là nguồn sự thật**: Redis chết thì app vẫn chạy, chỉ chậm hơn.
3. **Tải DB = QPS × (1 − hit rate)**: hit rate 99% xuống 95% là DB gánh gấp 5; đo hit rate theo từng loại key.

## 1. Luồng đọc viết thế nào?

```java
User get(long id) {
    String key = "user:" + id;
    User u = redis.get(key);
    if (u != null) return u;                          // hit
    u = userRepo.findById(id).orElse(null);           // miss -> DB
    if (u != null) redis.setex(key, ttlWithJitter(600), u);
    return u;
}
```

## 2. Được và mất gì?

| Được | Mất |
|---|---|
| Đơn giản | Request đầu tiên luôn miss |
| Cache chỉ chứa dữ liệu thật sự được đọc | Có cửa sổ dữ liệu cũ giữa lúc ghi DB và xoá cache |
| Giá trị cache không cần giống bảng: lưu DTO đã gộp sẵn | Xoá cache thất bại thì dữ liệu cũ sống tới hết TTL |
| Redis chết thì vẫn chạy (chậm hơn), vì DB là nguồn sự thật | |

## 3. Vì sao vài phần trăm hit rate lại quan trọng?

**Tải xuống DB = QPS × (1 − hit rate).**

| Hit rate | DB nhận (100K QPS) |
|---|---|
| 99% | 1K QPS |
| 95% | 5K QPS (gấp 5) |

Vài phần trăm có thể là ranh giới giữa ổn định và sập DB. Latency trung bình ≈ `hit × t_cache + miss × t_db`.

## 4. Hit rate thấp do đâu?

- **TTL quá ngắn**.
- **Key chứa phần biến thiên** (timestamp, tham số thừa).
- **Bộ nhớ quá nhỏ**, eviction liên tục.
- **Dữ liệu phân bố đều**, ít key nóng.

## Câu hỏi nối tiếp

- **Đo hit rate ở đâu?** `keyspace_hits`/`keyspace_misses` trong `INFO stats`; alert khi tụt đột ngột. Đo theo loại key, vì tỉ lệ tổng đẹp có thể che một loại miss nặng.
- **Sao xoá key thay vì update khi ghi?** Update có thể bị đảo thứ tự giữa hai writer; xoá thì idempotent.
- **Bẫy:** "Hit rate cao là đủ." Invalidation sai thì cache vẫn trả dữ liệu sai; đúng quan trọng hơn nhanh.

::::deep[Câu trả lời mẫu khoảng 45 giây]
> "Cache-aside là ứng dụng tự điều phối giữa cache và DB. Đọc thì hỏi Redis trước; hit thì trả luôn, miss thì đọc DB, ghi vào Redis kèm TTL có jitter rồi trả. Ghi thì cập nhật DB trước rồi xoá key, không update key: update dễ bị hai writer ghi đè sai thứ tự, và tốn RAM cho dữ liệu ít ai đọc. Ưu điểm là đơn giản, chỉ cache thứ được đọc, Redis chết thì vẫn chạy bằng DB. Nhược điểm là lần đọc đầu luôn chậm và có cửa sổ dữ liệu cũ; nếu bước xoá key lỗi thì dữ liệu cũ sống tới hết TTL, nên tôi luôn đặt TTL làm lưới an toàn và theo dõi hit rate theo từng loại key."
::::
