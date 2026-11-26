---
title: "TTL trong Redis hoạt động thế nào và khi Redis đầy bộ nhớ thì chuyện gì xảy ra?"
level: mid
access: free
order: 40
tags: [ttl, eviction, lru, lfu]
posts: [redis-ben-trong-vi-sao-nhanh, su-co-cache-avalanche-breakdown-penetration]
related: [cache-avalanche-breakdown, redis-latency-hot-key-big-key, redis-replication-sentinel-cluster]
---

## Trả lời ngắn

Key hết hạn không bị xoá ngay: Redis xoá lười (khi có ai truy cập key) và xoá chủ động bằng cách định kỳ lấy mẫu ngẫu nhiên các key có TTL. Khi chạm `maxmemory`, Redis áp dụng `maxmemory-policy`: mặc định `noeviction` từ chối lệnh ghi; với cache nên chọn `allkeys-lru` hoặc `allkeys-lfu`.

## Giải thích sâu

### Expiration

- Lazy: mỗi lần đọc key, Redis kiểm tra hạn và xoá nếu đã quá hạn.
- Active: khoảng 10 lần/giây, lấy mẫu 20 key có TTL, xoá key hết hạn; nếu hơn 25% mẫu đã hết hạn thì lặp tiếp. Vì vậy bộ nhớ có thể chứa key "chết" một thời gian.
- Replica không tự xoá key hết hạn; nó chờ lệnh `DEL` từ master. Từ Redis 3.2, replica trả về "không tồn tại" cho key đã hết hạn khi đọc, nhưng bộ nhớ chỉ được giải phóng khi master gửi `DEL`.

### Eviction

| Policy | Ý nghĩa |
|---|---|
| `noeviction` | Lỗi OOM khi ghi; hợp khi Redis là kho chính |
| `allkeys-lru` / `allkeys-lfu` | Đuổi key ít dùng gần đây / ít dùng nhất |
| `volatile-lru` / `volatile-lfu` / `volatile-ttl` | Chỉ đuổi key có TTL |
| `allkeys-random` | Ngẫu nhiên |

LRU của Redis là xấp xỉ: lấy mẫu `maxmemory-samples` (mặc định 5) key và đuổi key cũ nhất. LFU (Redis 4+) dùng bộ đếm logarit có suy giảm theo thời gian, chống được việc một đợt scan một lần đẩy dữ liệu nóng ra. W-TinyLFU (Caffeine) đi xa hơn: cửa sổ nhỏ LRU + bộ lọc tần suất quyết định key mới có được vào hay không, thường cho hit rate cao nhất cho local cache.

## Mẹo trả lời / Câu hỏi nối tiếp

- Đặt `maxmemory` khoảng 70–80% RAM máy, chừa chỗ cho fork khi BGSAVE và fragmentation.
- Theo dõi `evicted_keys` và `expired_keys`; evicted tăng đều nghĩa là cache quá nhỏ.
- Ý Senior: thêm jitter vào TTL để tránh hàng loạt key hết hạn cùng lúc.
- **Hiểu lầm thường gặp:** key hết hạn đúng giây là RAM được giải phóng ngay. Thực tế phụ thuộc vào lazy/active expiration.
