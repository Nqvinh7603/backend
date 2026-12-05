---
title: "Kafka hay RabbitMQ: chọn theo 8 tình huống thật"
description: "So sánh Kafka và RabbitMQ cho backend Java: log đọc lại được hay hàng đợi xoá sau ack, bảng so sánh lưu trữ, định tuyến, thứ tự, delay, quy mô, và 8 tình huống thật kèm lựa chọn và lý do."
date: 2026-12-05
area: messaging
level: mid
access: free
kind: concept
series: backend-advanced
tags: [kafka, rabbitmq, message-broker, broker-selection, event-streaming]
---

:::summary
```mermaid
flowchart TD
  A{"Cần đọc lại event cũ, hoặc nhiều nhóm đọc độc lập?"} -->|"có"| K["Kafka"]
  A -->|"không"| B{"Cần routing, delay, priority, việc làm một lần?"}
  B -->|"có"| R["RabbitMQ"]
  B -->|"không, vài nghìn việc/ngày"| D["Bảng DB + SKIP LOCKED"]
```

- **Kafka** là **log**: giữ message theo retention, consumer tự nhớ offset, **đọc lại được**.
- **RabbitMQ** là **hàng đợi**: định tuyến qua exchange, đẩy cho consumer, **xoá sau ack**.
- Chọn theo **ngữ nghĩa** trước (đọc lại hay làm một lần), quy mô sau.
- Thứ tự: Kafka theo partition; RabbitMQ theo queue khi chỉ một consumer.
- Nhiều hệ thống dùng **cả hai**: Kafka cho event nghiệp vụ, RabbitMQ cho task queue.

**Đọc tiếp nếu:** team đang cãi nhau Kafka hay RabbitMQ, hoặc phỏng vấn hỏi "vì sao không dùng cái kia".
:::

::::sheet
### Ghi nhớ
- Kafka: sổ cái ghi mãi, ai cũng đọc lại được.
- RabbitMQ: hộp thư, lấy thư ra là hết.
- Kafka không có delay, priority, routing theo mẫu.
- RabbitMQ classic/quorum queue không replay; Streams thì có.
### Điểm phỏng vấn
- Khác nhau bản chất? → Log giữ theo retention so với queue xoá sau ack.
- Service mới cần dữ liệu 7 ngày qua? → Kafka, đọc lại từ offset cũ.
- Gửi nhắc thanh toán sau 30 phút? → RabbitMQ: TTL + DLX hoặc delayed exchange.
### Lỗi thường gặp
- Chọn Kafka vì "nhanh hơn" khi tải chỉ 50 msg/s.
- Dùng Kafka làm task queue có retry từng việc: thiếu delay, phải tự dựng retry topic.
- Nói "RabbitMQ không bền": quorum queue + publisher confirm vẫn bền.
::::

## 1. Vấn đề

Team cần: phát `OrderPaid` cho 5 service, gửi 200.000 email/ngày có retry, và nhắc khách thanh toán sau 30 phút. Một người muốn "Kafka cho tất cả", người kia muốn RabbitMQ. Chọn sai là 6 tháng tự dựng tính năng broker kia có sẵn.

## 2. Ý chính

Dễ nhớ: RabbitMQ là **hộp thư** (lấy thư ra là hết), Kafka là **sổ cái** (ghi mãi, ai cũng đọc lại được).

| | Kafka | RabbitMQ |
| --- | --- | --- |
| Lưu trữ | log, giữ theo retention (mặc định 7 ngày) | queue, xoá sau ack |
| Giao | consumer kéo (pull), tự giữ offset | broker đẩy (push), theo dõi ack |
| Đọc lại | có, tua offset | không (trừ RabbitMQ Streams) |
| Định tuyến | topic, key → partition | exchange: direct, topic, fanout, headers |
| Thứ tự | trong một partition | trong một queue, một consumer |
| Delay, priority | không có | TTL + DLX, priority queue |
| Retry từng message | tự dựng (retry topic) | nack + DLX |
| Thông lượng | hàng trăm nghìn msg/s một cụm nhỏ | hàng chục nghìn msg/s |

### 2.1 Tám tình huống thật

| Tình huống | Chọn | Vì sao |
| --- | --- | --- |
| `OrderPaid` cho 5 service, thêm service mới không sửa producer | **Kafka** | mỗi service một consumer group, đọc độc lập |
| Service mới phải dựng lại dữ liệu từ event 7 ngày qua | **Kafka** | replay từ offset cũ; queue mới chỉ nhận message từ lúc bind |
| CDC từ database sang search, analytics (Debezium) | **Kafka** | hệ sinh thái Kafka Connect, giữ thứ tự theo khoá chính |
| 200.000 email/ngày, mỗi email retry riêng | **RabbitMQ** | work queue, ack từng việc, DLX cho email lỗi |
| Nhắc thanh toán sau 30 phút | **RabbitMQ** | TTL + DLX; Kafka không có delay |
| Việc ưu tiên cao (khách VIP) phải đi trước | **RabbitMQ** | priority queue |
| Định tuyến theo `tenant.region.type` | **RabbitMQ** | topic exchange khớp mẫu |
| 2.000 job/ngày, đã có PostgreSQL | **Không cái nào** | bảng + `FOR UPDATE SKIP LOCKED`, cùng transaction với dữ liệu |

Xem mô phỏng: [Kafka: partition, consumer group và offset](/architecture/kafka-consumer-group/) và [RabbitMQ: exchange chia message vào các queue](/architecture/rabbitmq-routing/).

## 3. Trong Java

Cùng một event, hai cách nhận trong Spring:

```java
// Kafka: mỗi group đọc đủ; group mới đặt earliest thì đọc lại từ đầu retention
@KafkaListener(topics = "orders", groupId = "loyalty",
               properties = "auto.offset.reset=earliest")
void loyalty(OrderPaid e) { points.add(e.customerId(), e.total()); }

// RabbitMQ: queue riêng bind vào exchange; chỉ nhận message đến sau khi bind
@RabbitListener(bindings = @QueueBinding(
    value = @Queue("loyalty"), exchange = @Exchange(value = "orders", type = "topic"),
    key = "order.paid.#"))
void loyaltyRabbit(OrderPaid e) { points.add(e.customerId(), e.total()); }
```

Ngôn ngữ khác: Go `franz-go` / `amqp091-go`; Node.js `kafkajs` / `amqplib`.

## 4. Làm việc với AI

**Giao cho AI:** liệt kê yêu cầu messaging của hệ thống thành bảng (đọc lại? delay? priority? msg/s?).

**Tự kiểm trong lựa chọn AI đưa ra:**

- [ ] Lý do bắt đầu từ ngữ nghĩa (đọc lại hay làm một lần), không từ "nhanh hơn".
- [ ] Có số tải thật (msg/s, kích thước message, retention cần).
- [ ] Nêu cách làm delay và retry trên broker đã chọn.
- [ ] Nêu đội có vận hành được broker đó không (hoặc dùng bản managed).

## 5. Bài tập

### Bài 1: Chọn giữa hai thiết kế

AI đề xuất: "Dùng Kafka cho mọi thứ. Email lỗi thì consumer `Thread.sleep(60_000)` rồi thử lại. Nhắc thanh toán: lưu vào topic `reminders`, consumer đọc, chưa đủ 30 phút thì `seek` lại." Đánh giá và đề xuất.

::::deep[Lời giải Bài 1]
- `Thread.sleep(60s)` chặn cả partition: mọi email sau phải chờ, và vượt `max.poll.interval.ms` thì consumer bị đá, gây rebalance.
- `seek` lại để chờ đủ 30 phút là vòng lặp đọc liên tục, tốn CPU và chặn message khác cùng partition.
- **Đề xuất:** Kafka cho `OrderPaid` (nhiều service, cần replay). RabbitMQ cho email (work queue + DLX retry có backoff) và nhắc thanh toán (TTL + DLX). Nếu phải giữ một broker: Kafka + retry topic không chặn (`@RetryableTopic`), còn nhắc thanh toán để scheduler quét bảng DB.
::::

## Tóm tắt

- Kafka là log đọc lại được; RabbitMQ là queue xoá sau ack.
- Cần replay hoặc nhiều nhóm đọc độc lập: Kafka.
- Cần routing, delay, priority, retry từng việc: RabbitMQ.
- Tải nhỏ và đã có database: bảng + `SKIP LOCKED`.
- Dùng cả hai là bình thường khi mỗi cái làm đúng việc của nó.

Đọc thêm: [RabbitMQ: exchange, binding, routing key](/posts/rabbitmq-exchange-queue-routing).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| retention | /rɪˈten.ʃən/ | thời gian giữ message | "Kafka keeps events for seven days, so a new service can replay them." |
| replay | /ˈriː.pleɪ/ | đọc lại | "We replayed the topic from offset zero to rebuild the read model." |
| task queue | /tæsk kjuː/ | hàng đợi việc | "Emails go through a task queue with per-message retries." |
| priority queue | /praɪˈɔːr.ə.t̬i kjuː/ | queue có độ ưu tiên | "VIP jobs use a priority queue." |
| delayed delivery | /dɪˈleɪd dɪˈlɪv.ɚ.i/ | giao trễ | "Kafka has no delayed delivery, so reminders go through RabbitMQ." |
| managed service | /ˈmæn.ɪdʒd ˈsɝː.vɪs/ | dịch vụ được vận hành sẵn | "If the team can't run Kafka, a managed service changes the trade-off." |
