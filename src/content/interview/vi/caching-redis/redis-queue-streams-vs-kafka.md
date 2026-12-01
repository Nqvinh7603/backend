---
title: "Dùng Redis làm hàng đợi thế nào: List, Sorted Set, Pub/Sub, Streams hay chuyển sang Kafka?"
level: mid
access: pro
order: 430
subtopic: redis-patterns
tags: [redis, queue, streams]
posts: [redis-cau-truc-du-lieu-thuc-te]
related: [redis-use-cases-data-structures, redis-persistence-rdb-aof]
quiz:
  question: "Worker `LPOP` một job từ Redis List rồi crash trước khi xử lý xong. Job đó thế nào?"
  options:
    - "Redis tự đưa job về list sau một timeout"
    - "Job nằm trong PEL chờ `XAUTOCLAIM` nhận lại"
    - "Job mất, vì pop đã xoá nó khỏi list"
    - "Job vẫn ở list vì pop chỉ đánh dấu đã đọc"
  answer: 2
  why: "Pop xoá phần tử ngay và List không có ack. Muốn an toàn thì `BLMOVE` sang list đang xử lý kèm reaper, hoặc dùng Streams có PEL và `XACK`; PEL là của Streams, không phải List."
---

## Trả lời ngắn

Chọn theo mức tin cậy cần có: **List** đơn giản nhưng **mất message** khi worker crash sau pop, **Pub/Sub** subscriber offline là mất, **Streams** có consumer group và ack, **Sorted Set** cho hàng đợi trễ. Cần **lưu lâu, replay, throughput rất lớn** thì chọn **Kafka**.

```mermaid
flowchart TD
  Q{"Cần gì ở hàng đợi?"} -->|"đơn giản nhất"| L["List + BLMOVE"]
  Q -->|"chạy sau một thời điểm"| Z["Sorted Set, score là giờ"]
  Q -->|"ack, consumer group"| S["Redis Streams"]
  Q -->|"lưu lâu, replay"| K["Kafka"]
  Q -->|"broadcast, mất cũng được"| P["Pub/Sub"]
```

**3 ý phải nói:**

1. **List**: dùng `BLMOVE` sang list "đang xử lý" + **reaper** để không mất message khi worker chết.
2. **ZSET** làm hàng đợi trễ, claim bằng **visibility timeout**; job có thể chạy lại nên **handler phải idempotent**.
3. **Streams**: consumer group, `XACK`, **PEL** và `XAUTOCLAIM`; nhưng nằm trong RAM, một stream một node, nên lưu lâu và scale lớn thì **Kafka**.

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

## Câu hỏi nối tiếp

- **Pub/Sub dùng vào đâu?** Thông báo realtime, invalidation cho local cache: nơi mất vài message cũng không sao.
- **Streams đủ cho cỡ nào?** Job nội bộ vài nghìn message/giây; chọn theo yêu cầu độ bền và replay, không theo sở thích.
- **Hàng đợi at-least-once cần gì?** Consumer idempotent và dead-letter cho job lỗi lặp lại.
- **Bẫy:** "Redis có AOF nên làm queue bền như Kafka." Replication async và failover vẫn có thể mất message đã ack.
