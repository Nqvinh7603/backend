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

Key hết hạn chỉ bị xoá khi có người đọc hoặc khi Redis quét định kỳ. Chạm `maxmemory` thì mặc định `noeviction` báo lỗi khi ghi; làm cache nên đặt `allkeys-lru` hoặc `allkeys-lfu`.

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

## 1. Lỗi OOM và cách chọn `maxmemory-policy`

Log hiện `OOM command not allowed when used memory > 'maxmemory'` khi Redis đầy mà `maxmemory-policy` còn mặc định. Đọc vẫn chạy, còn `SET` nào cũng bị từ chối. Redis không ghi phần tràn xuống đĩa. Muốn tự bỏ key thì chọn policy:

| Chính sách | Ý nghĩa |
|---|---|
| `noeviction` | báo lỗi khi ghi; hợp khi Redis là kho chính |
| `allkeys-lru` | đuổi key lâu không dùng nhất |
| `allkeys-lfu` | đuổi key ít dùng nhất |
| `volatile-ttl` | đuổi key có TTL gần hết hạn nhất |
| `volatile-lru`, `volatile-lfu` | như trên, chỉ xét key có TTL |

## 2. Key hết hạn vẫn nằm trong RAM

Đặt `EX 60` thì sau 60 giây `GET` trả về nil, nhưng chỗ nhớ chưa chắc đã trả lại. Redis chỉ xoá khi có lệnh chạm tới key, hoặc khi quét nền gặp nó: khoảng 10 lượt mỗi giây, mỗi lượt lấy mẫu 20 key có TTL. Replica thì chờ `DEL` từ master.

## 3. LRU và LFU chọn key để đuổi

LRU chỉ nhìn lần dùng gần nhất. Job đêm đọc lướt cả triệu key lạnh thì chúng đều "vừa mới dùng", key nóng có thể bị đuổi. LFU (từ Redis 4) đếm tần suất, giảm dần theo thời gian, nên key chỉ đọc một lần bị đuổi trước.

Cả hai đều xấp xỉ: cần chỗ thì Redis lấy mẫu 5 key rồi đuổi key đáng đuổi nhất.

## Câu hỏi nối tiếp

- **Đặt `maxmemory` bao nhiêu?** Khoảng 70–80% RAM máy, chừa chỗ cho snapshot.
- **Theo dõi gì?** `evicted_keys` tăng đều nghĩa là cache quá nhỏ.
- **Bẫy:** Chọn `volatile-lru` trong khi key không có TTL. Không có key nào để đuổi, ghi vẫn lỗi OOM.
