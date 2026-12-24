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
  wrong:
    - "AOF có ghi từng lệnh, nhưng `everysec` chỉ fsync xuống đĩa mỗi giây một lần. Phần chưa fsync sẽ mất khi crash."
    - "Đó là khi chỉ dùng RDB. Có AOF thì các lệnh sau snapshot vẫn nằm trong file AOF."
    - "AOF nối thêm lệnh vào file ngay khi có lệnh ghi, không đợi tới lúc shutdown."
---

## Trả lời ngắn

**RDB** chụp dữ liệu định kỳ: nạp nhanh nhưng **mất thay đổi** từ lần chụp cuối. **AOF** **ghi lại từng lệnh ghi**: `everysec` mất tối đa **1 giây**.

```mermaid
flowchart TD
  Q{"Crash thì mất được bao nhiêu?"} -->|"vài phút"| R["Chỉ RDB"]
  Q -->|"khoảng 1 giây"| A["AOF everysec + RDB"]
  Q -->|"gần như không"| D["Dữ liệu chính ở DB"]
```

**3 ý phải nói:**

1. Production thường bật cả RDB và AOF.
2. Chụp snapshot có thể làm RAM gần gấp đôi.
3. Không dùng Redis làm kho chính cho tiền.

## 1. Hai cách khác nhau thế nào?

Giống chụp ảnh căn phòng mỗi giờ (RDB) và ghi nhật ký từng món dời đi (AOF).

| | RDB | AOF |
|---|---|---|
| Nội dung | ảnh chụp tại một thời điểm | log lệnh ghi |
| Mất khi crash | từ lần chụp cuối (phút) | `everysec`: khoảng 1 giây |
| Khôi phục | nhanh | chậm hơn (chạy lại lệnh) |

## 2. Chụp snapshot có làm Redis chậm không?

Có, một chút. Lệnh `fork()` có thể chặn hàng chục tới hàng trăm ms khi dữ liệu 20–30 GB. Sau đó trang nhớ nào bị sửa trong lúc chụp sẽ bị nhân bản, RAM có thể **gần gấp đôi**: phải chừa RAM.

## 3. Redis có làm kho chính được không?

Được, nếu dữ liệu vừa RAM và chấp nhận mất khoảng 1 giây khi crash.

| Hợp | Không hợp |
|---|---|
| session, giỏ hàng, bảng xếp hạng | số dư tài khoản, đơn hàng |

## Câu hỏi nối tiếp

- **`appendfsync always` có chậm không?** Có, mỗi lệnh ghi một lần đồng bộ đĩa, throughput giảm mạnh.
- **Backup thế nào?** Copy file RDB ra object storage định kỳ, và thử khôi phục thật.
- **Bẫy:** "Bật AOF `everysec` là không bao giờ mất dữ liệu." Vẫn mất tối đa khoảng 1 giây, cộng phần chưa sang replica khi failover.
