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

Memcached là cache chuỗi đa luồng, không lưu đĩa, không replica. Redis có nhiều kiểu dữ liệu, persistence và replica. Dự án mới thường chọn Redis hoặc Valkey.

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

## 1. Leaderboard cần sorted set, Memcached chỉ có chuỗi

Người chơi được cộng 10 điểm. Với Redis, một lệnh `ZINCRBY` cập nhật điểm và giữ luôn thứ hạng, rồi `ZRANGE ... REV` lấy ra 10 người đứng đầu.

Memcached chỉ thấy value là một chuỗi byte. Ứng dụng phải đọc cả bảng điểm về, sửa, rồi ghi đè lại; hai request làm cùng lúc có thể mất một lần cộng nếu không dùng CAS.

## 2. Restart node: Memcached mất cache, Redis nạp lại được

Memcached khởi động lại là cache trống, cũng không có replication sẵn. Redis ghi được xuống đĩa bằng RDB hoặc AOF, có replica, còn Sentinel hoặc Cluster lo việc chuyển sang replica khi node chính chết.

Đổi lại, Memcached xử lý lệnh trên nhiều luồng nên một node dùng được nhiều lõi. Redis chạy lệnh trên một luồng.

## 3. Mặc định chọn Redis hoặc Valkey

Dự án thường bắt đầu bằng cache rồi cần thêm session, lock. Memcached hợp khi chỉ cache object đã serialize, cần nhiều lõi và chấp nhận mất cache.

Về giấy phép, Redis 7.4 (2024) bỏ BSD nên cộng đồng tách ra Valkey (BSD, Linux Foundation), AWS và Google Cloud đều có dịch vụ. Redis 8 (2025) thêm lựa chọn AGPLv3.

## Câu hỏi nối tiếp

- **Redis một luồng có chậm hơn Memcached?** Mỗi node Redis vẫn đạt hàng trăm nghìn lệnh/giây; cần hơn thì shard bằng Cluster.
- **Đổi Redis sang Valkey có phải sửa code?** Thường không: cùng giao thức, Lettuce, Jedis, Spring Data Redis dùng được.
- **Bẫy:** Thấy Redis có persistence rồi bỏ luôn PostgreSQL thì khi sập, AOF vẫn có thể mất khoảng 1 giây dữ liệu, lại không có truy vấn quan hệ.
