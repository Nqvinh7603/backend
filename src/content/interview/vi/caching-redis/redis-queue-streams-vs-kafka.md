---
title: "Dùng Redis làm hàng đợi thế nào: List, Sorted Set, Pub/Sub, Streams hay chuyển sang Kafka?"
level: mid
access: pro
order: 430
subtopic: redis-patterns
tier: extended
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
  wrong:
    - "List không có ack hay timeout nhận lại. Đã pop ra thì Redis không còn giữ job đó."
    - "PEL và `XAUTOCLAIM` là của Streams với consumer group. List không có danh sách chờ ack nào."
    - "`LPOP` lấy phần tử ra và xoá luôn khỏi list, không có trạng thái đã đọc."
---

## Trả lời ngắn

**List** đơn giản nhưng **mất message** khi worker chết sau khi lấy ra; **Streams** có nhóm consumer và xác nhận (ack). Cần **lưu lâu, đọc lại, lượng rất lớn** thì dùng **Kafka**.

```mermaid
flowchart TD
  Q{"Cần gì ở hàng đợi?"} -->|"đơn giản nhất"| L["List + BLMOVE"]
  Q -->|"chạy sau một thời điểm"| Z["Sorted Set"]
  Q -->|"ack, consumer group"| S["Redis Streams"]
  Q -->|"lưu lâu, đọc lại"| K["Kafka"]
```

**3 ý phải nói:**

1. List dùng `BLMOVE` để không mất job.
2. Streams có ack và danh sách chờ.
3. Lưu lâu, scale lớn thì dùng Kafka.

## 1. Làm List an toàn hơn thế nào?

Giống bưu tá cầm thư ra khỏi bưu cục rồi ngã xe: thư mất luôn. `BRPOP` lấy job ra; worker chết giữa chừng là job biến mất.

```text
BLMOVE queue processing RIGHT LEFT 0   # chuyển sang list "đang xử lý"
LREM processing 1 <msg>                # xong thì xoá
```

Một tiến trình dọn dẹp đưa job kẹt quá lâu trong `processing` về lại hàng đợi.

## 2. Streams làm được gì?

- `XREADGROUP`: mỗi message giao cho **một consumer** trong nhóm, xong thì `XACK`.
- Message chưa ack nằm trong danh sách chờ (PEL); `XAUTOCLAIM` chuyển message treo sang consumer khác.
- Hàng đợi trễ thì dùng Sorted Set, điểm số là giờ chạy.

## 3. Redis Streams hay Kafka?

| | Redis Streams | Kafka |
|---|---|---|
| Lưu ở | RAM | đĩa, giữ nhiều ngày |
| Scale | một stream một node | nhiều partition, nhiều broker |
| Vận hành | có sẵn nếu đã có Redis | cụm riêng |

## Câu hỏi nối tiếp

- **Pub/Sub dùng vào đâu?** Thông báo realtime, xoá local cache: nơi mất vài message không sao.
- **Job có thể chạy lại thì cần gì?** Consumer chạy lại không gây hại (idempotent), có hàng đợi lỗi cho job hỏng lặp lại.
- **Bẫy:** "Redis có AOF nên làm queue bền như Kafka." Replication bất đồng bộ vẫn có thể mất message đã ack khi failover.
