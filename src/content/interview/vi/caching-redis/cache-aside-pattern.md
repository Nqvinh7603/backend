---
title: "Cache-aside hoạt động thế nào và vì sao cache hit rate quan trọng?"
level: junior
access: free
order: 10
tags: [cache-aside, hit-rate]
posts: [cache-aside-va-invalidation]
related: [cache-write-strategies, cache-invalidation-delete-vs-update, cache-db-consistency-race]
---

## Trả lời ngắn

Với cache-aside (lazy loading), ứng dụng tự quản cache: đọc thì hỏi cache trước, miss thì đọc DB rồi ghi vào cache kèm TTL; ghi thì cập nhật DB rồi xoá key. Hit rate là tỉ lệ request được cache phục vụ; nó quyết định DB còn phải gánh bao nhiêu tải và latency trung bình là bao nhiêu.

## Giải thích sâu

Luồng đọc chuẩn:

```java
User get(long id) {
    String key = "user:" + id;
    User u = redis.get(key);
    if (u != null) return u;                 // hit
    u = userRepo.findById(id).orElse(null);  // miss -> DB
    if (u != null) redis.setex(key, ttlWithJitter(600), u);
    return u;
}
```

Ưu điểm: đơn giản, cache chỉ chứa dữ liệu thực sự được đọc, Redis chết thì hệ thống vẫn chạy được (chậm hơn) vì DB là nguồn sự thật. Nhược điểm: request đầu tiên luôn miss, và có cửa sổ dữ liệu cũ giữa lúc ghi DB và xoá cache.

Vì sao hit rate quan trọng: tải xuống DB = QPS × (1 − hit rate). Với 100K QPS, hit rate 99% thì DB nhận 1K QPS; tụt còn 95% thì DB nhận 5K QPS, tức gấp 5 lần. Nghĩa là vài phần trăm hit rate có thể là ranh giới giữa ổn định và sập DB. Latency trung bình cũng xấp xỉ `hit × t_cache + miss × t_db`.

Hit rate thấp thường do TTL quá ngắn, key chứa thành phần biến thiên (timestamp, tham số thừa), bộ nhớ quá nhỏ khiến eviction liên tục, hoặc dữ liệu vốn có phân bố đều (ít key nóng).

## Mẹo trả lời / Câu hỏi nối tiếp

- Nêu số liệu: theo dõi `keyspace_hits`/`keyspace_misses` trong `INFO stats`, alert khi hit rate tụt đột ngột.
- Hỏi tiếp hay gặp: vì sao xoá key thay vì update khi ghi; khi nào dùng read-through/write-through.
- Ý ghi điểm Senior: hit rate nên đo theo từng loại key, vì một tỉ lệ tổng đẹp có thể che một loại key miss nặng.
- **Hiểu lầm thường gặp:** hit rate cao là đủ. Cache vẫn có thể trả dữ liệu sai nếu invalidation sai; tính đúng quan trọng hơn tốc độ.
