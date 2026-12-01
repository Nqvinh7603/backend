---
title: "Redis có những kiểu dữ liệu chính nào và mỗi kiểu dùng cho bài toán gì?"
level: junior
access: free
order: 210
subtopic: redis-core
tags: [redis, data-structures]
posts: [redis-cau-truc-du-lieu-thuc-te, redis-ben-trong-vi-sao-nhanh]
related: [why-redis-single-threaded-fast, redis-queue-streams-vs-kafka, redis-counters-at-scale]
quiz:
  question: "Cần leaderboard 10 triệu người chơi, điểm cập nhật liên tục và phải lấy được thứ hạng của một người. Kiểu dữ liệu nào hợp nhất?"
  options:
    - "List, sort lại sau mỗi lần cập nhật điểm"
    - "Sorted set, với `ZADD` và `ZREVRANK`"
    - "Hash, mỗi field là điểm của một người"
    - "Set, vì mỗi người chơi chỉ xuất hiện một lần"
  answer: 1
  why: "Sorted set là skiplist + hashtable nên cập nhật điểm và lấy hạng đều O(log N) trên server. Hash và Set không có thứ tự, còn List phải sort lại cả danh sách."
---

## Trả lời ngắn

**Redis** là kho key-value **trong RAM** với **cấu trúc dữ liệu có sẵn**: cache, session, bộ đếm, rate limit, lock, leaderboard, hàng đợi nhẹ. Chọn đúng kiểu thì mỗi thao tác là **một lệnh O(1) hoặc O(log N) trên server**.

```mermaid
flowchart TD
  Q{"Bài toán là gì?"} -->|"cache, counter, lock"| S["String"]
  Q -->|"sửa từng field"| H["Hash"]
  Q -->|"phần tử duy nhất"| ST["Set"]
  Q -->|"xếp hạng, hàng đợi trễ"| Z["Sorted set"]
  Q -->|"log có consumer group"| X["Stream"]
```

**3 ý phải nói:**

1. Chọn kiểu để thao tác là **một lệnh atomic trên server**, thay vì đọc cả object về app rồi ghi lại.
2. **Hash** khi sửa từng field, **JSON string** khi đọc ghi nguyên khối; hash nhỏ lưu dạng **`listpack`** rất gọn.
3. **Sorted set** = **skiplist + hashtable**: `ZADD`/`ZRANK` O(log N), hợp leaderboard và hàng đợi trễ.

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

## Câu hỏi nối tiếp

- **Ví dụ cụ thể?** Giỏ hàng bằng hash + TTL 30 ngày.
- **Khi nào không dùng Redis?** Cần truy vấn ad-hoc, join, transaction ACID bền, hoặc dữ liệu lớn hơn RAM nhiều.
- **Kiểm tra encoding và kích thước?** `OBJECT ENCODING key`, `MEMORY USAGE key`.
- **Bẫy:** "Redis chỉ là cache string." Giá trị lớn nhất nằm ở cấu trúc dữ liệu atomic trên server.
