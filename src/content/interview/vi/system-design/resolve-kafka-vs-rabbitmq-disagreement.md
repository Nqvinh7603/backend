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

Chuyển cuộc tranh luận từ **"công nghệ nào tốt hơn"** sang **"yêu cầu của chúng ta là gì"**: thống nhất **tiêu chí và trọng số** trước (thứ tự, replay, throughput, routing, độ quen vận hành), chấm từng phương án, cần thì **spike đo thật**. Quyết định ghi vào **ADR** kèm điều kiện xem lại; dữ liệu không phân thắng bại thì người có quyền chốt.

## 1. Kafka và RabbitMQ khác nhau ở đâu?

| Tiêu chí | Kafka | RabbitMQ |
|---|---|---|
| Mô hình | Log bền, consumer tự giữ offset | Broker đẩy message, xoá khi ack |
| Replay | Có, theo retention | Không (trừ streams) |
| Thứ tự | Trong một partition | Trong một queue, một consumer |
| Throughput | Rất cao (trăm nghìn+/s) | Cao vừa, độ trễ thấp |
| Routing | Đơn giản theo topic/key | Linh hoạt: exchange, routing key |
| Hợp với | Event streaming, CDC, nhiều consumer độc lập | Task queue, RPC, routing phức tạp |

## 2. Gỡ bế tắc thế nào?

1. **Thống nhất tiêu chí và trọng số** trước khi nói tên công nghệ.
2. **Chấm điểm** từng phương án theo tiêu chí.
3. Chỗ còn tranh cãi thì **spike đo thật**.
4. Ghi **ADR** kèm **tín hiệu khách quan** để xem lại.
5. Chốt xong thì **disagree and commit**.

Hỏi cả **chi phí vận hành thật**: team đã chạy cụm nào trên production, có managed service không.

## 3. Review một thiết kế queue cần soát gì?

- **Order**: cần thứ tự không, theo key nào; partition key đúng chưa.
- **Duplication**: at-least-once nên consumer phải **idempotent** (dedup key, upsert).
- **Relationship**: message phụ thuộc nhau (create trước update) đến lệch thì sao.
- **Direction**: ai sở hữu topic, có vòng lặp event không.
- **Consistency**: ghi DB và gửi message có nguyên tử không (**outbox**).
- **Vận hành**: retry có backoff, DLQ và quy trình xử lý DLQ, alert theo consumer lag, schema evolution.

## Tóm tắt

- Tranh luận về yêu cầu, không về công nghệ.
- Tiêu chí có trọng số, chấm điểm, spike nếu cần.
- ADR kèm điều kiện xem lại; disagree and commit.
- Checklist queue: thứ tự, trùng, quan hệ, hướng, consistency, vận hành.

## Câu hỏi nối tiếp

- **Dùng cả hai được không?** Được, nhưng mỗi hệ thống thêm vào là thêm on-call và kiến thức phải duy trì.
- **Ai chốt khi vẫn hoà?** Người có quyền quyết định (tech lead/architect), dựa trên tiêu chí đã thống nhất.
- **Bẫy:** "Kafka luôn tốt hơn vì nhanh hơn." Với task queue cần routing và ack từng message, RabbitMQ thường đơn giản hơn.

::::deep[Một bảng chấm điểm mẫu]
Ví dụ hệ thống xử lý đơn: thứ tự theo `order_id` (trọng số 3), replay để dựng lại read model (3), routing phức tạp (1), throughput 5K msg/s (2), team đã quen vận hành (2). Kafka thắng ở thứ tự theo key và replay; RabbitMQ thắng ở routing. Nhân trọng số ra tổng, và ghi trong ADR: "xem lại nếu cần routing theo hơn 10 loại sự kiện hoặc team không có người vận hành Kafka".
::::
