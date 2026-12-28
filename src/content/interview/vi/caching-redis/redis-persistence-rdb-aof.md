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

RDB chụp dữ liệu định kỳ: nạp nhanh nhưng mất thay đổi từ lần chụp cuối. AOF ghi lại từng lệnh ghi; `everysec` thì mất khoảng 1 giây.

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

## 1. RDB và AOF mất bao nhiêu dữ liệu khi crash

Snapshot chụp lúc 10:00, máy mất điện lúc 10:04. Chỉ có RDB thì khi bật lại, Redis nạp file đó và bốn phút giỏ hàng, session sau đó biến mất.

Có thêm AOF thì các lệnh ghi trong bốn phút ấy đã được nối vào file log. `appendfsync everysec` ép dữ liệu xuống đĩa mỗi giây một lần, nên chỉ giây cuối có thể mất. Nạp từ log chậm hơn vì phải chạy lại từng lệnh. Bật cả hai: AOF để mất ít, file RDB để chép đi backup.

## 2. Chụp RDB có thể làm RAM gần gấp đôi

Để chụp, Redis gọi `fork()` tạo tiến trình con. Với 20–30 GB dữ liệu, lời gọi này có thể chặn hàng chục tới hàng trăm ms. Sau đó trang nhớ nào bị sửa khi tiến trình con đang ghi file thì hệ điều hành phải sao một bản. Ghi nhiều thì gần như sao hết, nên phải chừa RAM.

## 3. Khi nào dùng Redis làm kho dữ liệu chính

Redis làm kho chính được khi dữ liệu vừa RAM và mất giây cuối vẫn chấp nhận được. Session, giỏ hàng, bảng xếp hạng nằm trong nhóm đó. Số dư tài khoản và đơn hàng để ở PostgreSQL.

## Câu hỏi nối tiếp

- **`appendfsync always` có chậm không?** Có, mỗi lệnh ghi phải đợi đồng bộ đĩa, throughput giảm mạnh.
- **Backup thế nào?** Copy file RDB ra object storage định kỳ, và thử khôi phục thật.
- **Bẫy:** Bật AOF `everysec` rồi hứa là không mất gì. Vẫn mất được khoảng 1 giây, cộng phần chưa kịp sang replica khi failover.
