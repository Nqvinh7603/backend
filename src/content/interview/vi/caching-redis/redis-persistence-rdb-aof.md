---
title: "RDB và AOF khác nhau thế nào, và Redis có dùng làm kho dữ liệu chính được không?"
level: mid
access: pro
order: 110
tags: [redis, persistence, rdb, aof]
posts: [redis-persistence-replication-cluster, redis-cau-truc-du-lieu-thuc-te]
related: [redis-replication-sentinel-cluster, redis-queue-streams-vs-kafka, redis-ttl-expiration-eviction]
---

## Trả lời ngắn

RDB là snapshot nhị phân toàn bộ dữ liệu theo chu kỳ: file gọn, khởi động nhanh, nhưng mất mọi thay đổi kể từ snapshot gần nhất. AOF ghi lại từng lệnh ghi: mất ít hơn (thường tối đa khoảng 1 giây với `appendfsync everysec`) nhưng file lớn hơn và cần rewrite. Production thường bật cả hai. Redis có thể làm kho chính cho dữ liệu chịu được mất vài giây, còn dữ liệu tài chính hay cần truy vấn phức tạp thì không nên.

## Giải thích sâu

| | RDB | AOF |
|---|---|---|
| Nội dung | Snapshot tại một thời điểm | Log lệnh ghi |
| Mất dữ liệu khi crash | Từ snapshot cuối (phút) | `always`: gần 0; `everysec`: ~1s; `no`: do OS |
| Kích thước / restore | Nhỏ, nạp nhanh | Lớn, replay chậm hơn |
| Chi phí | Fork định kỳ | fsync + rewrite định kỳ |

`BGSAVE` có chặn Redis không? Lệnh `fork()` chạy trên luồng chính và phải sao chép page table: với 20–30 GB dữ liệu có thể chặn hàng chục đến hàng trăm ms (xem `latest_fork_usec`). Sau đó process con ghi file nhờ copy-on-write; nếu ghi nhiều trong lúc snapshot, mỗi page bị sửa được nhân bản, bộ nhớ có thể tăng gần gấp đôi. Vì vậy nên tắt Transparent Huge Pages và chừa RAM.

Từ Redis 7.0 (và Valkey) AOF là multi-part: một file base (dạng RDB khi bật preamble) + các file incremental + manifest, rewrite không còn giữ buffer trong bộ nhớ. Bật `aof-use-rdb-preamble` để restore nhanh.

### Redis làm kho chính?

Được, nếu: dữ liệu vừa RAM, chấp nhận mất khoảng 1 giây khi crash, chấp nhận mất các lệnh ghi chưa kịp replicate khi failover (replication bất đồng bộ), và truy cập theo key. Ví dụ: session, giỏ hàng, leaderboard, feature flag. Không hợp: số dư tài khoản, đơn hàng, dữ liệu cần truy vấn ad-hoc, báo cáo, hay ràng buộc giữa các bảng.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: `appendfsync always` có làm chậm không? Có, mỗi lệnh ghi một fsync, throughput giảm mạnh.
- Ý Senior: `WAIT numreplicas timeout` giảm khả năng mất khi failover nhưng không biến Redis thành CP.
- Nêu backup: copy file RDB ra object storage định kỳ, thử restore thật.
- **Hiểu lầm thường gặp:** bật AOF `everysec` là không bao giờ mất dữ liệu. Vẫn mất tối đa khoảng 1 giây, và thêm phần chưa replicate khi failover.
