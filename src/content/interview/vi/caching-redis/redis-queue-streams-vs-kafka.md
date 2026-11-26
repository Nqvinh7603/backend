---
title: "Dùng Redis làm hàng đợi thế nào: List, Sorted Set, Pub/Sub, Streams hay chuyển sang Kafka?"
level: mid
access: pro
order: 100
tags: [redis, queue, streams]
posts: [redis-cau-truc-du-lieu-thuc-te]
related: [redis-use-cases-data-structures, redis-persistence-rdb-aof]
---

## Trả lời ngắn

List với `LPUSH`/`BRPOP` đơn giản nhưng mất message nếu worker crash sau khi pop. Pub/Sub là fire-and-forget, subscriber offline là mất. Streams có consumer group, ack và danh sách pending nên hợp hàng đợi công việc cần tin cậy vừa phải. Hàng đợi trễ thì dùng Sorted Set với score là thời điểm chạy. Khi cần lưu lâu, replay, throughput rất lớn hay nhiều consumer độc lập thì chọn Kafka.

## Giải thích sâu

### List an toàn hơn

`BRPOP` lấy message ra khỏi list; worker chết giữa chừng thì message biến mất. Dùng `BLMOVE queue processing RIGHT LEFT` để chuyển atomic sang list "đang xử lý", xử lý xong `LREM`; một reaper đưa message kẹt quá lâu về lại queue.

### Hàng đợi trễ bằng ZSET

`ZADD delayed <runAt> <jobId>`. Worker dùng Lua để claim atomic: `ZRANGEBYSCORE delayed 0 now LIMIT 0 10` rồi `ZREM`, chỉ worker nào `ZREM` trả về 1 mới sở hữu job, nên không xử lý trùng. Nếu worker crash ngay sau khi claim, job mất; cách chữa là claim bằng cách cập nhật score thành `now + visibilityTimeout` thay vì xoá, xử lý xong mới `ZREM`; quá hạn mà chưa xong thì job tự hiện lại cho worker khác. Vì vậy handler phải idempotent.

### Streams

`XADD`, `XREADGROUP` (mỗi message giao cho một consumer trong group), `XACK`. Message chưa ack nằm trong PEL; `XAUTOCLAIM` chuyển message treo sang consumer khác. Giới hạn kích thước bằng `MAXLEN ~`.

| Tiêu chí | Redis Streams | Kafka |
|---|---|---|
| Lưu trữ | RAM, giới hạn bởi bộ nhớ | Đĩa, giữ ngày/tuần |
| Độ bền | Phụ thuộc AOF, replication async | Replication + ISR, `acks=all` |
| Scale | Một stream nằm trên một node | Partition trên nhiều broker |
| Vận hành | Có sẵn nếu đã có Redis | Cụm riêng |

## Mẹo trả lời / Câu hỏi nối tiếp

- Chọn theo yêu cầu độ bền và replay, không theo sở thích; Streams đủ cho job nội bộ vài nghìn msg/s.
- Hỏi tiếp: Pub/Sub dùng vào đâu? Đẩy thông báo realtime, invalidation cho local cache, nơi mất vài message cũng không sao.
- Ý Senior: mọi hàng đợi at-least-once đều cần consumer idempotent và cơ chế dead-letter cho job lỗi lặp lại.
- **Hiểu lầm thường gặp:** Redis có AOF nên làm queue cũng bền như Kafka. Replication async và failover vẫn có thể mất message đã ack.
