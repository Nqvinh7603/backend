---
title: "RDB và AOF khác nhau thế nào, và Redis có dùng làm kho dữ liệu chính được không?"
level: mid
access: pro
order: 350
subtopic: redis-core
tags: [redis, persistence, rdb, aof]
posts: [redis-persistence-replication-cluster, redis-cau-truc-du-lieu-thuc-te]
related: [redis-replication-sentinel-cluster, redis-queue-streams-vs-kafka, redis-ttl-expiration-eviction]
---

## Trả lời ngắn

**RDB** là **snapshot** nhị phân toàn bộ dữ liệu theo chu kỳ: file gọn, khởi động nhanh, nhưng **mất mọi thay đổi** kể từ snapshot gần nhất. **AOF** **ghi lại từng lệnh ghi**: mất ít hơn (thường tối đa khoảng **1 giây** với `appendfsync everysec`), nhưng file lớn hơn và cần rewrite. Production thường **bật cả hai**.

## 1. Hai cách khác nhau thế nào?

| Tiêu chí | RDB | AOF |
|---|---|---|
| Nội dung | Snapshot tại một thời điểm | Log lệnh ghi |
| Mất khi crash | Từ snapshot cuối (phút) | `always`: gần 0; `everysec`: ~1 s; `no`: do OS |
| Kích thước / restore | Nhỏ, nạp nhanh | Lớn, replay chậm hơn |
| Chi phí | Fork định kỳ | fsync + rewrite định kỳ |

## 2. `BGSAVE` có chặn Redis không?

**Có, một chút.** `fork()` chạy trên luồng chính và phải sao chép page table: 20–30 GB dữ liệu có thể chặn **hàng chục tới hàng trăm ms** (xem `latest_fork_usec`).

Sau đó process con ghi file nhờ **copy-on-write**: ghi nhiều trong lúc snapshot thì mỗi page bị sửa được nhân bản, bộ nhớ có thể **tăng gần gấp đôi**. Vì vậy tắt Transparent Huge Pages và **chừa RAM**.

## 3. AOF ở Redis 7 khác gì?

Từ Redis 7.0 (và Valkey), AOF là **multi-part**: một file base + các file incremental + manifest; rewrite không còn giữ buffer trong bộ nhớ. Bật `aof-use-rdb-preamble` để file base ở dạng RDB, restore nhanh.

## 4. Redis có làm kho chính được không?

**Được**, nếu dữ liệu vừa RAM, truy cập theo key, chấp nhận mất khoảng 1 giây khi crash và mất các lệnh ghi chưa kịp replicate khi failover (replication bất đồng bộ).

| Hợp | Không hợp |
|---|---|
| Session, giỏ hàng, leaderboard, feature flag | Số dư tài khoản, đơn hàng |
| | Truy vấn ad-hoc, báo cáo, ràng buộc giữa bảng |

## Tóm tắt

- RDB: snapshot, nhỏ, nạp nhanh, mất tới snapshot cuối.
- AOF: log lệnh, `everysec` mất ~1 giây.
- Fork chặn ngắn; copy-on-write có thể gấp đôi RAM.
- Production bật cả hai, chừa RAM, tắt THP.
- Redis làm kho chính chỉ cho dữ liệu chịu được mất vài giây.

## Câu hỏi nối tiếp

- **`appendfsync always` có chậm không?** Có, mỗi lệnh ghi một fsync, throughput giảm mạnh.
- **`WAIT` có làm Redis thành CP không?** `WAIT numreplicas timeout` giảm khả năng mất khi failover, nhưng không biến Redis thành CP.
- **Backup thế nào?** Copy file RDB ra object storage định kỳ, và thử restore thật.
- **Bẫy:** "Bật AOF `everysec` là không bao giờ mất dữ liệu." Vẫn mất tối đa khoảng 1 giây, cộng phần chưa replicate khi failover.
