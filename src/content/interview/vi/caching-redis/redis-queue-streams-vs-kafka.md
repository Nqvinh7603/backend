---
title: "Dùng Redis làm hàng đợi thế nào: List, Sorted Set, Pub/Sub, Streams hay chuyển sang Kafka?"
level: mid
access: pro
order: 430
subtopic: redis-patterns
tags: [redis, queue, streams]
posts: [redis-cau-truc-du-lieu-thuc-te]
related: [redis-use-cases-data-structures, redis-persistence-rdb-aof]
---

## Trả lời ngắn

**List** với `LPUSH`/`BRPOP` đơn giản nhưng **mất message** nếu worker crash sau khi pop. **Pub/Sub** là fire-and-forget: subscriber offline là mất. **Streams** có consumer group, ack và danh sách pending: hợp hàng đợi công việc cần **tin cậy vừa phải**. Hàng đợi trễ dùng **Sorted Set** với score là thời điểm chạy. Cần **lưu lâu, replay, throughput rất lớn**, nhiều consumer độc lập thì chọn **Kafka**.

## 1. Làm List an toàn hơn thế nào?

`BRPOP` lấy message ra khỏi list; worker chết giữa chừng thì message biến mất.

```text
BLMOVE queue processing RIGHT LEFT 0   # chuyển atomic sang list "đang xử lý"
... xử lý ...
LREM processing 1 <msg>                # xong thì xoá
```

Một **reaper** đưa message kẹt quá lâu ở `processing` về lại queue.

## 2. Hàng đợi trễ bằng ZSET?

- `ZADD delayed <runAt> <jobId>`.
- Worker dùng Lua để claim: `ZRANGEBYSCORE delayed 0 now LIMIT 0 10`, chỉ worker có `ZREM` trả về 1 mới sở hữu job.
- **Crash ngay sau claim thì mất job.** Cách chữa: claim bằng cách **đặt score thành `now + visibilityTimeout`** thay vì xoá, xong mới `ZREM`; quá hạn thì job tự hiện lại cho worker khác.

Vì job có thể chạy lại, **handler phải idempotent**.

## 3. Streams làm được gì?

- `XADD`; `XREADGROUP`: mỗi message giao cho **một consumer** trong group; `XACK`.
- Message chưa ack nằm trong **PEL** (pending entries list); `XAUTOCLAIM` chuyển message treo sang consumer khác.
- Giới hạn kích thước bằng `MAXLEN ~`.

## 4. Redis Streams hay Kafka?

| Tiêu chí | Redis Streams | Kafka |
|---|---|---|
| Lưu trữ | RAM, giới hạn bởi bộ nhớ | Đĩa, giữ ngày/tuần |
| Độ bền | Phụ thuộc AOF, replication async | Replication + ISR, `acks=all` |
| Scale | Một stream nằm trên một node | Partition trên nhiều broker |
| Vận hành | Có sẵn nếu đã có Redis | Cụm riêng |

## Tóm tắt

- List: đơn giản; dùng `BLMOVE` + reaper để không mất.
- Pub/Sub: offline là mất.
- ZSET: hàng đợi trễ, claim bằng visibility timeout.
- Streams: consumer group, ack, PEL.
- Lưu lâu, replay, throughput lớn: Kafka.

## Câu hỏi nối tiếp

- **Pub/Sub dùng vào đâu?** Thông báo realtime, invalidation cho local cache: nơi mất vài message cũng không sao.
- **Streams đủ cho cỡ nào?** Job nội bộ vài nghìn message/giây; chọn theo yêu cầu độ bền và replay, không theo sở thích.
- **Hàng đợi at-least-once cần gì?** Consumer idempotent và dead-letter cho job lỗi lặp lại.
- **Bẫy:** "Redis có AOF nên làm queue bền như Kafka." Replication async và failover vẫn có thể mất message đã ack.
