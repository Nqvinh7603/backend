---
title: "Redis có những kiểu dữ liệu chính nào và mỗi kiểu dùng cho bài toán gì?"
level: junior
access: free
order: 310
subtopic: redis-core
tags: [redis, data-structures]
posts: [redis-cau-truc-du-lieu-thuc-te, redis-ben-trong-vi-sao-nhanh]
related: [why-redis-single-threaded-fast, redis-queue-streams-vs-kafka, redis-counters-at-scale]
---

## Trả lời ngắn

**Redis** là kho key-value **trong RAM** với các **cấu trúc dữ liệu có sẵn**, hay dùng làm cache, session, bộ đếm, rate limit, lock, leaderboard, hàng đợi nhẹ. Chọn đúng kiểu dữ liệu thì thao tác là **một lệnh O(1) hoặc O(log N) trên server**, thay vì đọc cả object về app rồi ghi lại.

## 1. Kiểu nào cho việc gì?

| Kiểu | Ví dụ dùng | Lệnh tiêu biểu |
|---|---|---|
| String | Cache JSON, counter, lock | `SET k v EX 60 NX`, `INCR` |
| Hash | Object nhiều field, giỏ hàng (`cart:{user}` → sku: qty) | `HSET`, `HINCRBY`, `HGETALL` |
| List | Feed gần đây, hàng đợi đơn giản | `LPUSH`, `LTRIM`, `BLMOVE` |
| Set | Tag, người đã like, phần tử duy nhất | `SADD`, `SISMEMBER`, `SINTER` |
| Sorted set | Leaderboard, hàng đợi trễ, sliding window | `ZADD`, `ZREVRANGE`, `ZRANK` |
| Stream | Log sự kiện có consumer group | `XADD`, `XREADGROUP`, `XACK` |
| HyperLogLog / Bitmap | Đếm unique xấp xỉ, điểm danh theo ngày | `PFADD`, `SETBIT` |

## 2. Hash hay JSON string cho một user?

- **Hash**: khi cần đọc/sửa **từng field** (`HINCRBY` điểm thưởng) mà không ghi đè cả object.
- **JSON string**: khi luôn đọc/ghi **nguyên khối** và object lồng nhau.

Hash nhỏ (mặc định ≤ 128 field, giá trị ≤ 64 byte) lưu dạng **`listpack`** rất gọn; vượt ngưỡng thì chuyển sang hashtable tốn RAM hơn nhiều. **Chia nhỏ hash** có thể tiết kiệm đáng kể bộ nhớ.

## 3. Sorted set nhanh nhờ đâu?

- **Skiplist + hashtable**: `ZADD`/`ZRANK` O(log N), lấy top-K O(log N + K).
- Chọn skiplist thay cây cân bằng vì **cài đơn giản, range scan tự nhiên**, hiệu năng tương đương.
- Leaderboard **50 triệu người chơi** vẫn chạy tốt trên một ZSET (vài GB RAM), hoặc chia theo season/region.

## Tóm tắt

- Redis = key-value trong RAM + cấu trúc dữ liệu atomic.
- Chọn kiểu để mỗi thao tác là một lệnh trên server.
- Hash cho sửa từng field; JSON cho đọc nguyên khối.
- Hash nhỏ dùng listpack, rất gọn.
- ZSET: skiplist, hợp leaderboard và hàng đợi trễ.

## Câu hỏi nối tiếp

- **Ví dụ cụ thể?** Giỏ hàng bằng hash + TTL 30 ngày.
- **Khi nào không dùng Redis?** Cần truy vấn ad-hoc, join, transaction ACID bền, hoặc dữ liệu lớn hơn RAM nhiều.
- **Kiểm tra encoding và kích thước?** `OBJECT ENCODING key`, `MEMORY USAGE key`.
- **Bẫy:** "Redis chỉ là cache string." Giá trị lớn nhất nằm ở cấu trúc dữ liệu atomic trên server.
