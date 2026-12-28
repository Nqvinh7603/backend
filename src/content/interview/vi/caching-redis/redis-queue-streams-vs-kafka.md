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

List đơn giản nhưng mất job khi worker chết. Streams có consumer group và ack. Cần lưu lâu, đọc lại, lượng rất lớn thì dùng Kafka.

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

## 1. `BRPOP` làm mất job, `BLMOVE` giữ lại một bản

Worker gọi `BRPOP`, nhận job gửi email, rồi bị kill giữa lúc deploy. Email chưa gửi mà job đã bị xoá khỏi list, nên không ai làm lại. `BLMOVE` chuyển job sang list thứ hai trong cùng một lệnh:

```text
BLMOVE queue processing RIGHT LEFT 0   # chuyển sang list "đang xử lý"
LREM processing 1 <msg>                # xong thì xoá
```

Cần thêm một tiến trình dọn dẹp, đưa job nằm quá lâu trong `processing` về lại `queue`.

## 2. Streams có sẵn ack và nhận lại job treo

`XREADGROUP` giao mỗi message cho một consumer trong nhóm, làm xong thì consumer gọi `XACK`. Message chưa ack nằm trong danh sách chờ (PEL), và `XAUTOCLAIM` chuyển những cái treo lâu sang consumer khác. Cần ack thì chọn Streams, khỏi tự viết phần dọn dẹp.

Job chạy vào giờ hẹn thì hợp với Sorted Set hơn: score là giờ chạy, worker lấy những job đã tới giờ.

## 3. Khi nào chuyển từ Streams sang Kafka

Streams nằm trong RAM và mỗi stream chỉ ở một node. Đã có Redis và lượng job vừa phải thì Streams đủ dùng. Khi cần giữ message nhiều ngày để đọc lại, hoặc một node không tải nổi, chuyển sang Kafka: dữ liệu nằm trên đĩa và chia ra nhiều partition. Cái giá là phải vận hành thêm một cụm riêng.

## Câu hỏi nối tiếp

- **Pub/Sub dùng vào đâu?** Thông báo realtime, xoá local cache: nơi mất vài message không sao.
- **Job có thể chạy lại thì cần gì?** Consumer chạy lại không gây hại (idempotent), có hàng đợi lỗi cho job hỏng lặp lại.
- **Bẫy:** Bật AOF rồi coi Redis bền như Kafka. Replication bất đồng bộ nên failover vẫn có thể mất message mà Redis đã báo ghi xong.
