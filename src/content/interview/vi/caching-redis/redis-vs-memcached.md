---
title: "Redis và Memcached khác nhau thế nào, và khi nào chọn cái nào cho dự án?"
level: mid
access: free
order: 330
subtopic: redis-core
tags: [redis, memcached, valkey, cache]
posts: [redis-ben-trong-vi-sao-nhanh, redis-cau-truc-du-lieu-thuc-te]
related: [redis-use-cases-data-structures, why-redis-single-threaded-fast, redis-persistence-rdb-aof, multi-level-cache-local-redis]
---

## Trả lời ngắn

**Memcached** là **cache key–value thuần**: giá trị là chuỗi byte, **đa luồng**, không lưu xuống đĩa, không replication, cụm do **client tự chia key**. **Redis** là **kho dữ liệu trong bộ nhớ** có **nhiều kiểu dữ liệu** (hash, list, set, sorted set, stream), thao tác nguyên tử, Lua, **persistence**, **replication** và **Cluster**. Dự án mới gần như luôn chọn **Redis hoặc Valkey** (bản fork mã nguồn mở của Redis); Memcached chỉ thắng khi cần **cache chuỗi đơn giản, rất lớn**, tận dụng nhiều lõi CPU trên mỗi node.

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

## Tóm tắt

- Memcached: key–value chuỗi, đa luồng, không persistence, không replication.
- Redis/Valkey: nhiều kiểu dữ liệu, nguyên tử, persistence, Cluster.
- Mặc định chọn Redis hoặc Valkey; Memcached cho cache chuỗi đơn giản rất lớn.
- Xem giấy phép: Valkey BSD, Redis 8 có AGPLv3.

## Câu hỏi nối tiếp

- **Redis đơn luồng có chậm hơn Memcached?** Mỗi node Redis thường đạt hàng trăm nghìn ops/giây; cần hơn thì shard bằng Cluster. Memcached tận dụng nhiều lõi trên một node tốt hơn.
- **Đổi từ Redis sang Valkey có phải sửa code?** Thường không: Valkey giữ tương thích giao thức và lệnh của Redis 7.2; Lettuce, Jedis, Spring Data Redis dùng được.
- **Bẫy:** "Redis có persistence nên dùng làm database chính thay PostgreSQL." AOF `everysec` vẫn có thể mất khoảng 1 giây dữ liệu, replication bất đồng bộ, và không có truy vấn quan hệ.

::::deep[Memcached cấp phát bộ nhớ thế nào và vì sao điều đó quan trọng]
Memcached chia RAM thành **slab class**, mỗi class chứa các chunk cùng cỡ (ví dụ 96 B, 120 B, 152 B…); item vào chunk nhỏ nhất vừa nó. Không phân mảnh, cấp phát nhanh, nhưng **lãng phí** phần dư của chunk và có thể **"đóng cứng" slab**: khi phân bố kích thước item thay đổi, class này đầy và đuổi key trong khi class khác còn trống. Các bản mới có slab rebalancer tự chuyển trang giữa các class.

Redis dùng **jemalloc** cấp phát theo từng giá trị và có `activedefrag` để chống phân mảnh. Đổi lại, mỗi key Redis tốn thêm vài chục byte metadata, nên lưu hàng trăm triệu key nhỏ thì gom vào hash nhỏ để tiết kiệm bộ nhớ.
::::
