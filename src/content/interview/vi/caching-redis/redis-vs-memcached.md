---
title: "Redis và Memcached khác nhau thế nào, và khi nào chọn cái nào cho dự án?"
level: mid
access: free
order: 230
subtopic: redis-core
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
---

## Trả lời ngắn

**Memcached** là **cache key–value thuần**: chuỗi byte, **đa luồng**, không persistence, không replication. **Redis** là **kho dữ liệu trong bộ nhớ** có **nhiều kiểu dữ liệu**, thao tác nguyên tử, persistence, replication và Cluster; dự án mới gần như luôn chọn **Redis hoặc Valkey**.

```mermaid
flowchart TD
  Q{"Cần cấu trúc, atomic,<br/>persistence?"} -->|"có"| R["Redis hoặc Valkey"]
  Q -->|"không"| F{"Cần replica, failover?"}
  F -->|"có"| R
  F -->|"không, cần đa luồng"| M["Memcached"]
```

**3 ý phải nói:**

1. **Memcached**: key–value chuỗi, **đa luồng** dùng hết nhiều lõi mỗi node, mất cache là chấp nhận được.
2. **Redis/Valkey**: leaderboard, `INCR`, rate limiter, lock, **thao tác nguyên tử** phía server, **replica và failover**.
3. Giấy phép: Redis 7.4 đổi sang RSALv2/SSPLv1; **Valkey** là fork BSD; **Redis 8** thêm lựa chọn **AGPLv3**.

## 1. So sánh nhanh?

| Tiêu chí | Memcached | Redis / Valkey |
|---|---|---|
| Kiểu dữ liệu | Chuỗi byte | String, hash, list, set, sorted set, stream, bitmap, HyperLogLog… |
| Luồng xử lý | Đa luồng | Lệnh chạy đơn luồng, I/O đa luồng (6+) |
| Lưu xuống đĩa | Không | RDB, AOF |
| Replication, failover | Không có sẵn | Replica, Sentinel, Cluster |
| Giới hạn giá trị | Mặc định 1 MB mỗi item | Tới 512 MB mỗi string |
| Tính năng thêm | CAS (`gets`/`cas`) | Lua/Functions, pub/sub, TTL, transaction, lock |

## 2. Khi nào chọn Memcached?

- Chỉ cần **cache kết quả render hoặc object đã serialize**, không cần cấu trúc.
- Muốn **một node dùng hết nhiều lõi** mà không phải chạy nhiều shard.
- Mất cache là chấp nhận được hoàn toàn (khởi động lại = cache trống).

## 3. Khi nào chọn Redis/Valkey?

- Cần **cấu trúc dữ liệu**: leaderboard (sorted set), bộ đếm (`INCR`), rate limiter, hàng đợi nhẹ, session.
- Cần **thao tác nguyên tử** phía server thay vì đọc–sửa–ghi ở app.
- Cần **replica và failover** để cache không biến mất khi một node chết.
- Dùng làm nhiều việc cùng lúc: cache, lock phân tán, pub/sub.

## 4. Chuyện bản quyền hiện nay?

- Redis 7.4 (2024) đổi sang giấy phép **RSALv2/SSPLv1**, không còn BSD.
- Cộng đồng tách nhánh **Valkey** (Linux Foundation, BSD-3) từ Redis 7.2.4; Valkey 9.0 ra tháng 10/2025; AWS và Google Cloud đều có dịch vụ Valkey managed.
- **Redis 8** (2025) thêm lựa chọn **AGPLv3**, gộp JSON, tìm kiếm, time series vào bản mã nguồn mở.

## Câu hỏi nối tiếp

- **Redis đơn luồng có chậm hơn Memcached?** Mỗi node Redis thường đạt hàng trăm nghìn ops/giây; cần hơn thì shard bằng Cluster. Memcached tận dụng nhiều lõi trên một node tốt hơn.
- **Đổi từ Redis sang Valkey có phải sửa code?** Thường không: Valkey giữ tương thích giao thức và lệnh của Redis 7.2; Lettuce, Jedis, Spring Data Redis dùng được.
- **Bẫy:** "Redis có persistence nên dùng làm database chính thay PostgreSQL." AOF `everysec` vẫn có thể mất khoảng 1 giây dữ liệu, replication bất đồng bộ, và không có truy vấn quan hệ.

::::deep[Memcached cấp phát bộ nhớ thế nào và vì sao điều đó quan trọng]
Memcached chia RAM thành **slab class**, mỗi class chứa các chunk cùng cỡ (ví dụ 96 B, 120 B, 152 B…); item vào chunk nhỏ nhất vừa nó. Không phân mảnh, cấp phát nhanh, nhưng **lãng phí** phần dư của chunk và có thể **"đóng cứng" slab**: khi phân bố kích thước item thay đổi, class này đầy và đuổi key trong khi class khác còn trống. Các bản mới có slab rebalancer tự chuyển trang giữa các class.

Redis dùng **jemalloc** cấp phát theo từng giá trị và có `activedefrag` để chống phân mảnh. Đổi lại, mỗi key Redis tốn thêm vài chục byte metadata, nên lưu hàng trăm triệu key nhỏ thì gom vào hash nhỏ để tiết kiệm bộ nhớ.
::::
