---
title: "Redis và Memcached khác nhau thế nào, và khi nào chọn cái nào cho dự án?"
level: mid
access: pro
order: 230
subtopic: redis-core
tier: extended
tags: [redis, memcached, valkey, cache]
posts: [redis-ben-trong-vi-sao-nhanh, redis-cau-truc-du-lieu-thuc-te]
related: [redis-use-cases-data-structures, why-redis-single-threaded-fast, redis-persistence-rdb-aof, multi-level-cache-local-redis]
quiz:
  question: "Dự án cần rate limiter, lock, leaderboard và có replica, failover. Có người đề xuất Memcached vì nó đa luồng. Đánh giá đúng là gì?"
  options:
    - "Hợp lý, vì Memcached có sorted set nhanh hơn Redis"
    - "Hợp lý, vì Memcached có persistence và replication"
    - "Không hợp, vì Memcached chỉ là key–value chuỗi, không replica"
    - "Không hợp, vì Memcached chậm hơn Redis ở mọi loại tải"
  answer: 2
  why: "Memcached là cache key–value chuỗi, không persistence, không replication, không có sorted set cho leaderboard. Đa luồng là lợi thế thật, nhưng chỉ đáng khi cần cache thuần."
  wrong:
    - "Memcached không có sorted set. Nó chỉ lưu chuỗi theo key."
    - "Memcached không lưu đĩa và không có replication sẵn. Restart là mất hết dữ liệu."
    - "Memcached đa luồng, với cache chuỗi thuần nó không hề chậm. Lý do loại nó là thiếu tính năng, không phải tốc độ."
---

## Trả lời ngắn

**Memcached** là cache **chuỗi thuần**, **đa luồng**, không lưu đĩa, không replica. **Redis** có **nhiều kiểu dữ liệu**, lệnh atomic, persistence và replica; dự án mới gần như luôn chọn **Redis hoặc Valkey**.

```mermaid
flowchart TD
  Q{"Cần cấu trúc, atomic,<br/>persistence?"} -->|"có"| R["Redis hoặc Valkey"]
  Q -->|"không"| F{"Cần replica, failover?"}
  F -->|"có"| R
  F -->|"không, cần đa luồng"| M["Memcached"]
```

**3 ý phải nói:**

1. Memcached: chỉ cache chuỗi, mất là chấp nhận.
2. Redis: leaderboard, lock, replica, failover.
3. Valkey là fork mở của Redis.

## 1. So sánh nhanh?

Memcached như tủ khoá gửi đồ: gửi và lấy nhanh, thế thôi. Redis như nhà kho có kệ, ngăn, sổ sách và kho dự phòng.

| | Memcached | Redis / Valkey |
|---|---|---|
| Kiểu dữ liệu | chuỗi byte | string, hash, set, sorted set, stream… |
| Luồng | đa luồng | lệnh chạy một luồng |
| Lưu đĩa | không | RDB, AOF |
| Replica, failover | không có sẵn | replica, Sentinel, Cluster |

## 2. Khi nào chọn cái nào?

- **Memcached**: chỉ cần cache object đã serialize, muốn một node dùng hết nhiều lõi, khởi động lại mất cache cũng được.
- **Redis/Valkey**: cần sorted set, `INCR`, rate limiter, lock, session, hoặc cần cache không biến mất khi một node chết.

## 3. Chuyện giấy phép hiện nay?

- Redis 7.4 (2024) bỏ giấy phép BSD; cộng đồng tách ra **Valkey** (BSD, Linux Foundation), AWS và Google Cloud đều có dịch vụ Valkey.
- **Redis 8** (2025) thêm lựa chọn AGPLv3.

## Câu hỏi nối tiếp

- **Redis một luồng có chậm hơn Memcached?** Mỗi node Redis vẫn đạt hàng trăm nghìn lệnh/giây; cần hơn thì shard bằng Cluster.
- **Đổi Redis sang Valkey có phải sửa code?** Thường không: cùng giao thức, Lettuce, Jedis, Spring Data Redis dùng được.
- **Bẫy:** "Redis có persistence nên thay được PostgreSQL." AOF vẫn có thể mất khoảng 1 giây, và không có truy vấn quan hệ.
