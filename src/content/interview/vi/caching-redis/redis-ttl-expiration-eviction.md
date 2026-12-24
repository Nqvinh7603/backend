---
title: "TTL trong Redis hoạt động thế nào và khi Redis đầy bộ nhớ thì chuyện gì xảy ra?"
level: mid
access: pro
order: 240
subtopic: redis-core
tags: [ttl, eviction, lru, lfu]
posts: [redis-ben-trong-vi-sao-nhanh, su-co-cache-avalanche-breakdown-penetration]
related: [cache-avalanche-breakdown, redis-latency-hot-key-big-key, redis-replication-sentinel-cluster, cache-ttl-too-short-too-long]
quiz:
  question: "Redis dùng làm cache, chạm `maxmemory` mà vẫn để `maxmemory-policy` mặc định. Lệnh `SET` mới sẽ thế nào?"
  options:
    - "Bị từ chối với lỗi OOM, vì mặc định là `noeviction`"
    - "Thành công, Redis đuổi key ít dùng gần đây nhất"
    - "Thành công, Redis đuổi key sắp hết hạn trước"
    - "Thành công, Redis ghi phần tràn xuống đĩa"
  answer: 0
  why: "`maxmemory-policy` mặc định là `noeviction`: lệnh ghi bị lỗi khi đầy. Cache phải tự đặt `allkeys-lru` hoặc `allkeys-lfu`; Redis không ghi tràn xuống đĩa."
  wrong:
    - "Đó là hành vi của `allkeys-lru`, phải tự đặt. Mặc định Redis không đuổi key nào."
    - "Đuổi key gần hết hạn trước là policy `volatile-ttl`, phải tự bật."
    - "Redis giữ toàn bộ dữ liệu trong RAM. Đĩa chỉ dùng cho persistence (RDB, AOF), không chứa phần tràn."
---

## Trả lời ngắn

Key hết hạn **không bị xoá ngay**: xoá khi bị đọc hoặc khi quét định kỳ. Đầy `maxmemory` thì mặc định **`noeviction`** báo lỗi khi ghi; cache nên đặt **`allkeys-lru`** hoặc **`allkeys-lfu`**.

```mermaid
flowchart TD
  W["Lệnh ghi"] --> M{"Chạm maxmemory?"}
  M -->|"chưa"| OK["Ghi bình thường"]
  M -->|"noeviction"| E["Lỗi OOM"]
  M -->|"allkeys-lru, lfu"| V["Đuổi key ít dùng"]
```

**3 ý phải nói:**

1. Cache phải tự đổi `maxmemory-policy`.
2. Hết hạn không giải phóng RAM ngay giây đó.
3. LFU giữ được key nóng.

## 1. Key hết hạn bị xoá lúc nào?

Giống đồ ăn quá hạn trong tủ: chỉ bị vứt khi có người mở ra thấy, hoặc khi dọn tủ định kỳ.

- **Khi đọc**: Redis kiểm hạn và xoá nếu quá hạn.
- **Quét định kỳ**: khoảng 10 lần mỗi giây, lấy mẫu 20 key có TTL và xoá key hết hạn.

Replica không tự xoá; nó chờ lệnh `DEL` từ master.

## 2. Các chính sách đuổi key là gì?

| Chính sách | Ý nghĩa |
|---|---|
| `noeviction` | báo lỗi khi ghi; hợp khi Redis là kho chính |
| `allkeys-lru` / `allkeys-lfu` | đuổi key lâu không dùng / ít dùng nhất |
| `volatile-*` | chỉ đuổi key có TTL |

## 3. LRU của Redis chính xác cỡ nào?

Xấp xỉ: lấy mẫu 5 key rồi đuổi key cũ nhất. LFU (Redis 4+) đếm tần suất có giảm dần theo thời gian, nên một đợt đọc quét một lần không đẩy được key nóng ra.

## Câu hỏi nối tiếp

- **Đặt `maxmemory` bao nhiêu?** Khoảng 70–80% RAM máy, chừa chỗ cho snapshot.
- **Theo dõi gì?** `evicted_keys` tăng đều nghĩa là cache quá nhỏ.
- **Bẫy:** "Key hết hạn là RAM được giải phóng ngay." Còn tuỳ lúc đọc tới hay lúc quét định kỳ.
