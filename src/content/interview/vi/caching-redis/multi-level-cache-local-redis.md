---
title: "Khi nào dùng local cache trong JVM thay vì (hoặc cùng với) Redis?"
level: senior
access: pro
order: 150
subtopic: cache-basics
tags: [local-cache, caffeine, multi-level-cache]
posts: [cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [cache-db-consistency-race, redis-latency-hot-key-big-key, cache-avalanche-breakdown]
---

## Trả lời ngắn

**Local cache** (Caffeine) nhanh nhất, khoảng trăm nano giây, không qua mạng, nhưng **mỗi pod giữ một bản riêng** nên khó invalidate và tốn heap. Dùng cho dữ liệu **nhỏ, đọc rất nhiều, chịu được cũ vài giây**: config, danh mục, key cực nóng. **Redis** là cache **dùng chung** cho dữ liệu lớn hơn hoặc cần nhất quán hơn giữa các instance. Hai tầng thường đi cùng: **L1 local, L2 Redis, L3 DB**.

## 1. Hai loại cache khác nhau ra sao?

| Tiêu chí | Local (Caffeine) | Redis |
|---|---|---|
| Latency | ~100 ns | 0,2–1 ms (qua mạng) |
| Dung lượng | Giới hạn bởi heap, ảnh hưởng GC | Hàng chục GB, tách khỏi app |
| Nhất quán giữa pod | Mỗi pod một bản | Một bản chung |
| Khi Redis chết | Vẫn phục vụ | Mất cache |

## 2. Viết L1 thế nào?

```java
Cache<String, Product> l1 = Caffeine.newBuilder()
    .maximumSize(10_000)
    .expireAfterWrite(Duration.ofSeconds(10))
    .recordStats()
    .build();
Product p = l1.get(key, k -> redisOrDb(k));   // gộp các lần nạp cùng key
```

Ước lượng heap: 10K object × 2 KB = 20 MB là ổn; 10 triệu object thì không.

## 3. Invalidate L1 ở nhiều pod thế nào?

- **TTL ngắn** (5–30 giây): đơn giản nhất.
- **Phát sự kiện** qua Redis Pub/Sub hoặc Kafka để mọi pod xoá key. Pub/Sub có thể mất message, nên **vẫn giữ TTL**.
- **Client-side caching** (Redis 6+, tracking): server tự gửi invalidation cho client đã đọc key.

## 4. Cache khác buffer thế nào?

- **Cache** giữ bản sao để đọc lại nhanh; **bỏ đi vẫn đúng**.
- **Buffer** giữ dữ liệu tạm trên đường đi để gom ghi hoặc dàn đều tốc độ; **mất buffer là mất dữ liệu**.

## Tóm tắt

- L1 local cực nhanh, mỗi pod một bản.
- L2 Redis dùng chung, qua mạng.
- L1 chỉ cho dữ liệu nhỏ, nóng, chịu được cũ.
- Invalidate L1: TTL ngắn + sự kiện.
- Đo heap trước khi tăng kích thước L1.

## Câu hỏi nối tiếp

- **Hot key trên Redis Cluster xử lý thế nào?** L1 local là cách hiệu quả nhất.
- **Cái gì không nên vào L1?** Thứ mà dữ liệu cũ gây sai nghiệp vụ (tồn kho, số dư).
- **Bẫy:** "Thêm local cache luôn tốt hơn." Nó tạo N bản dữ liệu có thể lệch nhau, khó debug.
