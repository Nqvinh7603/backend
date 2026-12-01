---
title: "RDB và AOF khác nhau thế nào, và Redis có dùng làm kho dữ liệu chính được không?"
level: mid
access: pro
order: 250
subtopic: redis-core
tags: [redis, persistence, rdb, aof]
posts: [redis-persistence-replication-cluster, redis-cau-truc-du-lieu-thuc-te]
related: [redis-replication-sentinel-cluster, redis-queue-streams-vs-kafka, redis-ttl-expiration-eviction]
quiz:
  question: "Redis bật AOF với `appendfsync everysec` và crash đột ngột. Mất tối đa khoảng bao nhiêu dữ liệu?"
  options:
    - "Khoảng 1 giây ghi cuối cùng"
    - "Không mất gì, vì AOF ghi từng lệnh"
    - "Mọi thay đổi từ snapshot RDB cuối"
    - "Toàn bộ, vì AOF chỉ ghi lúc shutdown"
  answer: 0
  why: "`everysec` fsync mỗi giây một lần, nên crash mất tối đa khoảng 1 giây. Gần như không mất cần `always` (chậm); mất tới snapshot cuối là khi chỉ có RDB."
---

## Trả lời ngắn

**RDB** là **snapshot** định kỳ: file gọn, khởi động nhanh, nhưng **mất mọi thay đổi** từ snapshot cuối. **AOF** **ghi lại từng lệnh ghi**: với `appendfsync everysec` mất tối đa khoảng **1 giây**. Production thường **bật cả hai**.

```mermaid
flowchart TD
  Q{"Crash thì mất được bao nhiêu?"} -->|"vài phút"| R["Chỉ RDB"]
  Q -->|"khoảng 1 giây"| A["AOF everysec + RDB"]
  Q -->|"gần như không"| D["Dữ liệu chính ở DB"]
```

**3 ý phải nói:**

1. **RDB**: nhỏ, nạp nhanh, mất tới snapshot cuối; **AOF**: log lệnh, `everysec` mất ~1 giây, file lớn hơn, cần rewrite.
2. **`fork()` chặn ngắn** (hàng chục tới hàng trăm ms với 20–30 GB); **copy-on-write** có thể làm RAM **gần gấp đôi**: chừa RAM, tắt THP.
3. Redis làm **kho chính** chỉ cho dữ liệu chịu mất vài giây (session, giỏ hàng, leaderboard), không cho số dư hay đơn hàng.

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

## Câu hỏi nối tiếp

- **`appendfsync always` có chậm không?** Có, mỗi lệnh ghi một fsync, throughput giảm mạnh.
- **`WAIT` có làm Redis thành CP không?** `WAIT numreplicas timeout` giảm khả năng mất khi failover, nhưng không biến Redis thành CP.
- **Backup thế nào?** Copy file RDB ra object storage định kỳ, và thử restore thật.
- **Bẫy:** "Bật AOF `everysec` là không bao giờ mất dữ liệu." Vẫn mất tối đa khoảng 1 giây, cộng phần chưa replicate khi failover.
