---
title: "TTL trong Redis hoạt động thế nào và khi Redis đầy bộ nhớ thì chuyện gì xảy ra?"
level: mid
access: free
order: 340
subtopic: redis-core
tags: [ttl, eviction, lru, lfu]
posts: [redis-ben-trong-vi-sao-nhanh, su-co-cache-avalanche-breakdown-penetration]
related: [cache-avalanche-breakdown, redis-latency-hot-key-big-key, redis-replication-sentinel-cluster, cache-ttl-too-short-too-long]
---

## Trả lời ngắn

Key hết hạn **không bị xoá ngay**: Redis **xoá lười** (khi có ai truy cập key) và **xoá chủ động** bằng cách định kỳ lấy mẫu ngẫu nhiên các key có TTL. Khi chạm `maxmemory`, Redis áp dụng `maxmemory-policy`: mặc định **`noeviction`** từ chối lệnh ghi; với cache nên chọn **`allkeys-lru`** hoặc **`allkeys-lfu`**.

## 1. Key hết hạn bị xoá lúc nào?

- **Lazy**: mỗi lần đọc key, Redis kiểm hạn và xoá nếu quá hạn.
- **Active**: khoảng 10 lần mỗi giây, lấy mẫu 20 key có TTL, xoá key hết hạn; hơn 25% mẫu đã hết hạn thì lặp tiếp.
- Vì vậy bộ nhớ **có thể chứa key "chết"** một thời gian.

**Replica không tự xoá** key hết hạn; nó chờ lệnh `DEL` từ master. Từ Redis 3.2, replica trả "không tồn tại" cho key đã hết hạn khi đọc, nhưng bộ nhớ chỉ được giải phóng khi master gửi `DEL`.

## 2. Các eviction policy là gì?

| Policy | Ý nghĩa |
|---|---|
| `noeviction` | Lỗi OOM khi ghi; hợp khi Redis là kho chính |
| `allkeys-lru` / `allkeys-lfu` | Đuổi key ít dùng gần đây / ít dùng nhất |
| `volatile-lru` / `volatile-lfu` / `volatile-ttl` | Chỉ đuổi key có TTL |
| `allkeys-random` | Ngẫu nhiên |

## 3. LRU, LFU của Redis chính xác cỡ nào?

- **LRU xấp xỉ**: lấy mẫu `maxmemory-samples` (mặc định 5) key, đuổi key cũ nhất.
- **LFU** (Redis 4+): bộ đếm logarit có suy giảm theo thời gian, **chống được một đợt scan** đẩy dữ liệu nóng ra.
- **W-TinyLFU** (Caffeine): cửa sổ LRU nhỏ + bộ lọc tần suất quyết định key mới có được vào không; thường cho hit rate cao nhất cho local cache.

## Tóm tắt

- Hết hạn = xoá lười + xoá chủ động theo mẫu.
- RAM không được giải phóng đúng giây hết hạn.
- Replica chờ `DEL` từ master.
- Mặc định `noeviction`; cache dùng `allkeys-lru`/`allkeys-lfu`.
- LFU chống scan; Caffeine dùng W-TinyLFU.

## Câu hỏi nối tiếp

- **Đặt `maxmemory` bao nhiêu?** Khoảng 70–80% RAM máy, chừa chỗ cho fork khi BGSAVE và phân mảnh.
- **Theo dõi gì?** `evicted_keys` và `expired_keys`; evicted tăng đều nghĩa là cache quá nhỏ. Thêm jitter vào TTL để key không hết hạn hàng loạt.
- **Bẫy:** "Key hết hạn đúng giây là RAM được giải phóng ngay." Còn tuỳ lazy/active expiration.
