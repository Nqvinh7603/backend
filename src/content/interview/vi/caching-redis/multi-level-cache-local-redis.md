---
title: "Khi nào dùng local cache trong JVM thay vì (hoặc cùng với) Redis?"
level: senior
access: pro
order: 150
tags: [local-cache, caffeine, multi-level-cache]
posts: [cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [cache-db-consistency-race, redis-latency-hot-key-big-key, cache-avalanche-breakdown]
---

## Trả lời ngắn

Local cache (Caffeine) nhanh nhất, khoảng trăm nano giây, không qua mạng, nhưng mỗi pod giữ một bản riêng nên khó invalidate và tốn heap. Dùng nó cho dữ liệu nhỏ, đọc rất nhiều, chịu được cũ vài giây: config, danh mục, key cực nóng. Redis là cache dùng chung cho dữ liệu lớn hơn hoặc cần nhất quán hơn giữa các instance. Hai tầng thường đi cùng nhau: L1 local, L2 Redis, L3 DB.

## Giải thích sâu

| | Local (Caffeine) | Redis |
|---|---|---|
| Latency | ~100 ns | 0.2–1 ms (mạng) |
| Dung lượng | Giới hạn bởi heap, ảnh hưởng GC | Hàng chục GB, tách khỏi app |
| Nhất quán giữa pod | Mỗi pod một bản | Một bản chung |
| Khi Redis chết | Vẫn phục vụ | Mất cache |

Invalidation cho L1: TTL ngắn (5–30 giây) là cách đơn giản nhất; muốn nhanh hơn thì phát sự kiện qua Redis Pub/Sub hoặc Kafka để mọi pod xoá key. Pub/Sub có thể mất message, nên vẫn giữ TTL. Redis 6 có client-side caching (tracking): server tự gửi invalidation cho client đã đọc key.

```java
Cache<String, Product> l1 = Caffeine.newBuilder()
    .maximumSize(10_000)
    .expireAfterWrite(Duration.ofSeconds(10))
    .recordStats()
    .build();
Product p = l1.get(key, k -> redisOrDb(k));  // gộp các lần nạp cùng key
```

Cache khác buffer: cache giữ bản sao để đọc lại nhanh, bỏ đi vẫn đúng; buffer giữ dữ liệu tạm trên đường đi để gom ghi hoặc dàn đều tốc độ, mất buffer là mất dữ liệu.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nêu con số heap: 10K object × 2 KB = 20 MB, chấp nhận được; 10 triệu object thì không.
- Hỏi tiếp: hot key trên Redis Cluster xử lý thế nào? L1 local là cách hiệu quả nhất.
- Ý Senior: chỉ đưa vào L1 những thứ mà dữ liệu cũ không gây sai nghiệp vụ.
- **Hiểu lầm thường gặp:** thêm local cache luôn tốt hơn. Nó tạo N bản dữ liệu có thể lệch nhau và khó debug.
