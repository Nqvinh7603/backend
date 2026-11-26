---
title: "Hai senior trong team bất đồng Kafka hay RabbitMQ. Bạn xử lý thế nào và review thiết kế queue ra sao?"
level: senior
access: pro
order: 160
tags: [trade-off, messaging, decision-making]
posts: [phan-tich-trade-off-nhu-senior, giai-quyet-van-de-va-trade-off]
related: [trade-off-analysis-like-senior, defend-design-trade-offs-in-interview]
---

## Trả lời ngắn

Chuyển cuộc tranh luận từ "công nghệ nào tốt hơn" sang "yêu cầu của chúng ta là gì": thống nhất tiêu chí (thứ tự, replay, throughput, routing, độ quen vận hành) và trọng số trước, rồi chấm từng phương án, nếu cần thì làm spike đo thật. Quyết định ghi vào ADR kèm điều kiện xem lại; người có quyền quyết định chốt khi dữ liệu không phân thắng bại. Khi review một thiết kế queue, đi qua checklist: thứ tự, trùng lặp, quan hệ message, hướng luồng, consistency, retry/DLQ và monitoring lag.

## Giải thích sâu

| Tiêu chí | Kafka | RabbitMQ |
|---|---|---|
| Mô hình | Log bền, consumer tự giữ offset | Broker đẩy message, xoá khi ack |
| Replay | Có, theo retention | Không (trừ streams) |
| Thứ tự | Trong một partition | Trong một queue, một consumer |
| Throughput | Rất cao (trăm nghìn+/s) | Cao vừa, độ trễ thấp |
| Routing | Đơn giản theo topic/key | Linh hoạt: exchange, routing key |
| Hợp với | Event streaming, CDC, nhiều consumer độc lập | Task queue, RPC, routing phức tạp |

Checklist review queue:

- **Order**: có cần thứ tự không, theo key nào; partition key chọn đúng chưa.
- **Duplication**: at-least-once nên consumer phải idempotent (dedup key, upsert).
- **Relationship**: message phụ thuộc nhau (create trước update) xử lý thế nào khi đến lệch.
- **Direction**: ai sở hữu topic, có vòng lặp event không.
- **Consistency**: ghi DB và gửi message có nguyên tử không (outbox pattern).
- **Vận hành**: retry có backoff, DLQ và quy trình xử lý DLQ, alert theo consumer lag, schema evolution.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý ghi điểm: "disagree and commit" sau khi quyết định, và đặt tín hiệu khách quan để xem lại.
- Hỏi chi phí vận hành thật: team đã chạy cụm nào trong production, managed service có sẵn không.
- Nối tiếp: "Nếu cần cả hai?" — được, nhưng mỗi hệ thống thêm vào là thêm on-call và kiến thức phải duy trì.
- **Hiểu lầm thường gặp:** Kafka luôn tốt hơn vì nhanh hơn. Với task queue cần routing và ack từng message, RabbitMQ thường đơn giản hơn.
