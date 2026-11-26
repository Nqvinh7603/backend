---
title: "Redis có những kiểu dữ liệu chính nào và mỗi kiểu dùng cho bài toán gì?"
level: junior
access: free
order: 20
tags: [redis, data-structures]
posts: [redis-cau-truc-du-lieu-thuc-te, redis-ben-trong-vi-sao-nhanh]
related: [why-redis-single-threaded-fast, redis-queue-streams-vs-kafka, redis-counters-at-scale]
---

## Trả lời ngắn

Redis là kho key-value in-memory với các cấu trúc dữ liệu có sẵn, thường dùng làm cache, session, bộ đếm, rate limit, lock, leaderboard, hàng đợi nhẹ. Chọn đúng kiểu dữ liệu để thao tác là một lệnh O(1) hoặc O(log N) trên server, thay vì đọc cả object về app rồi ghi lại.

## Giải thích sâu

| Kiểu | Ví dụ dùng | Lệnh tiêu biểu |
|---|---|---|
| String | Cache JSON, counter, lock | `SET k v EX 60 NX`, `INCR` |
| Hash | Object nhiều field, giỏ hàng (`cart:{user}` → sku: qty) | `HSET`, `HINCRBY`, `HGETALL` |
| List | Feed gần đây, hàng đợi đơn giản | `LPUSH`, `LTRIM`, `BLMOVE` |
| Set | Tag, người đã like, phần tử duy nhất | `SADD`, `SISMEMBER`, `SINTER` |
| Sorted set | Leaderboard, hàng đợi trễ, sliding window | `ZADD`, `ZREVRANGE`, `ZRANK` |
| Stream | Log sự kiện có consumer group | `XADD`, `XREADGROUP`, `XACK` |
| HyperLogLog / Bitmap | Đếm unique xấp xỉ, điểm danh theo ngày | `PFADD`, `SETBIT` |

Hash hay JSON string cho một user? Hash khi cần đọc/sửa từng field (`HINCRBY` điểm thưởng) mà không ghi đè cả object; JSON string khi luôn đọc/ghi nguyên khối và object lồng nhau. Hash nhỏ (mặc định ≤ 128 field, giá trị ≤ 64 byte) được lưu dạng `listpack` rất gọn; vượt ngưỡng sẽ chuyển sang hashtable tốn RAM hơn nhiều, nên chia nhỏ hash có thể tiết kiệm đáng kể bộ nhớ.

Sorted set dùng skiplist + hashtable: `ZADD`/`ZRANK` O(log N), lấy top-K O(log N + K). Skiplist được chọn thay cây cân bằng vì cài đặt đơn giản, range scan tự nhiên và hiệu năng tương đương. Leaderboard 50 triệu người chơi vẫn chạy tốt trên một ZSET (vài GB RAM), hoặc chia theo season/region.

## Mẹo trả lời / Câu hỏi nối tiếp

- Kể một use case kèm lệnh cụ thể, ví dụ giỏ hàng bằng hash + TTL 30 ngày.
- Hỏi tiếp: khi nào không dùng Redis? Khi cần truy vấn ad-hoc, join, transaction ACID bền vững, hoặc dữ liệu lớn hơn RAM nhiều.
- Ý Senior: kiểm tra encoding bằng `OBJECT ENCODING key` và kích thước bằng `MEMORY USAGE key`.
- **Hiểu lầm thường gặp:** Redis chỉ là cache string. Phần lớn giá trị của Redis nằm ở các cấu trúc dữ liệu atomic trên server.
