---
title: "Kafka hay RabbitMQ: chọn theo việc bạn cần làm"
description: "Một team có ba việc: báo đơn đã trả tiền cho 5 service, gửi 200.000 email mỗi ngày, nhắc thanh toán sau 30 phút. Đi qua từng việc để thấy lúc nào Kafka hợp, lúc nào RabbitMQ đỡ việc hơn, và lúc nào chưa cần broker."
date: 2026-12-05
area: messaging
level: mid
access: free
kind: concept
series: backend-advanced
tags: [kafka, rabbitmq, message-broker, broker-selection, event-streaming]
---

:::summary
Hỏi trước hết là có ai cần đọc lại message cũ không. Có thì Kafka, vì nó giữ message theo thời hạn và mỗi nhóm đọc theo nhịp riêng. Nếu mỗi message là một việc làm xong thì bỏ, cần thử lại từng cái hoặc hẹn giờ, RabbitMQ đỡ việc hơn nhiều. Tải nhỏ và đã có PostgreSQL thì một bảng là đủ.
:::

::::sheet
### Ghi nhớ
- Kafka giữ message tới hết retention, nhóm nào cũng đọc lại được.
- RabbitMQ xoá message sau khi consumer ack.
- Kafka không có hẹn giờ giao, priority hay routing theo mẫu.
- Classic queue và quorum queue không đọc lại được, Streams thì được.
### Điểm phỏng vấn
- Khác nhau ở đâu? → Kafka giữ log theo retention, RabbitMQ xoá message sau ack.
- Service mới cần dữ liệu 7 ngày qua? → Kafka, vì đọc lại được từ offset cũ.
- Nhắc thanh toán sau 30 phút? → Job quét bảng đơn, hoặc RabbitMQ (hẹn giờ từ 4.4, bản cũ dùng TTL + DLX).
### Lỗi thường gặp
- Chọn Kafka vì "nhanh hơn" khi tải chỉ 50 message mỗi giây.
- Dùng Kafka làm task queue rồi phải tự dựng retry topic vì không hẹn giờ được.
- Nói RabbitMQ không bền dù đã có quorum queue và publisher confirm.
::::

Quý này team có ba việc: báo `OrderPaid` cho 5 service, gửi 200.000 email mỗi ngày, và nhắc khách chưa trả tiền sau 30 phút. Cuộc họp chọn Kafka hay RabbitMQ đã sang tiếng thứ hai. Tốc độ không giúp chọn: 200.000 email dồn vào một giờ cũng chỉ khoảng 56 message mỗi giây, còn RabbitMQ chịu được hàng chục nghìn, Kafka hàng trăm nghìn.

## Dùng Kafka khi nhiều service cần đọc lại event

**Chọn Kafka khi service thêm vào sau vẫn cần đọc những event đã xảy ra trước đó.**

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

| | Kafka | RabbitMQ |
| --- | --- | --- |
| Message nằm ở | Một log chung | Queue riêng của từng service |
| Bị xoá khi | Hết thời hạn lưu (retention, mặc định 7 ngày) | Service làm xong và báo lại (ack) |
| Service mới nhận được | Từ message cũ nhất còn lưu | Từ lúc queue được nối vào |

Mỗi service là một consumer group, tự nhớ mình đọc tới đâu bằng một con số gọi là offset. Vì vậy service tích điểm vào sau vẫn tính được các đơn tuần trước.

- Kafka chỉ giữ thứ tự trong một partition, nên hãy [dùng mã đơn làm key](https://steelreed.com/interview/messaging-kafka/kafka-message-key-partitioning/).
- Chép thay đổi từ database sang nơi khác (CDC) hay chạy trên Kafka cũng nhờ đọc lại được.
- Đang chạy RabbitMQ mà chỉ một chỗ cần đọc lại thì xem RabbitMQ Streams trước.

## Dùng RabbitMQ khi cần retry từng message

**Chọn RabbitMQ khi mỗi message là một việc làm xong thì bỏ, và một việc lỗi không được bắt các việc sau chờ.**

| Cần | RabbitMQ | Kafka |
| --- | --- | --- |
| Thử lại một email lỗi | Ack riêng từng message | Group chỉ lưu offset nên phải thêm topic thử lại. Share group (production từ 4.2) ack được từng message |
| Giãn khoảng cách các lần thử | Quorum queue từ bản 4.3 | Không hẹn được |
| Lỗi quá số lần | Sang dead letter exchange (DLX) cho người xem | Consumer tự chuyển sang một topic riêng, `@RetryableTopic` của Spring Kafka làm sẵn việc này |
| Ưu tiên, chia hướng theo mẫu | Priority, [topic exchange](https://steelreed.com/posts/rabbitmq-exchange-queue-routing/) | Không có |

Nghe nói RabbitMQ dễ mất message thì xem họ đã dùng quorum queue và publisher confirm chưa. Có hai thứ đó là đủ bền cho việc này.

## Hẹn giờ gửi message bằng RabbitMQ hoặc job quét bảng

**Kafka không có hẹn giờ giao. Riêng việc nhắc thanh toán, một job quét bảng đơn mỗi phút thường đơn giản hơn cả hai broker.**

| RabbitMQ | Cách hẹn giờ |
| --- | --- |
| Từ 4.4 (tháng 10/2026) | Gửi vào quorum queue kèm header `x-opt-delivery-time` |
| Bản cũ hơn | Cho nằm trong queue không ai đọc, TTL 30 phút, hết hạn đi qua DLX sang queue thật |
| Plugin delayed message exchange | Ngừng bảo trì từ tháng 9/2026, đừng dùng cho hệ thống mới |

Khách trả tiền ở phút 29 thì message đã hẹn vẫn tới, nên consumer phải xem đơn đã trả chưa rồi mới nhắc.

## Dùng bảng PostgreSQL với SKIP LOCKED khi tải nhỏ

**Chừng 2.000 việc nền mỗi ngày và đã có PostgreSQL thì một bảng là đủ, chưa cần broker.**

Worker lấy việc bằng [`FOR UPDATE SKIP LOCKED`](https://steelreed.com/interview/transactions/select-for-update-skip-locked/). Việc được ghi cùng transaction với đơn hàng, nên không có cảnh đơn lưu rồi mà message chưa gửi.

```mermaid
flowchart TD
  A{"Cần đọc lại event cũ, hoặc nhiều nhóm đọc độc lập?"} -->|"có"| K["Kafka"]
  A -->|"không"| B{"Cần routing, delay, priority, việc làm một lần?"}
  B -->|"có"| R["RabbitMQ"]
  B -->|"không, vài nghìn việc/ngày"| D["Bảng DB + SKIP LOCKED"]
```

Team ở đầu bài dùng Kafka cho `OrderPaid`, RabbitMQ cho email, job quét bảng cho nhắc thanh toán. Không có người vận hành cả hai broker thì giữ một cái và tự dựng phần thiếu, hoặc thuê bản managed.

## Bài tập

### Bài 1: Duyệt thiết kế dùng Kafka cho cả ba việc

Bạn nhờ AI thiết kế và nhận được: "Dùng Kafka cho mọi thứ. Email lỗi thì consumer `Thread.sleep(60_000)` rồi thử lại. Nhắc thanh toán: lưu vào topic `reminders`, consumer đọc, chưa đủ 30 phút thì `seek` lại." Chỗ nào sẽ hỏng khi chạy thật, và bạn đổi thế nào?

::::deep[Lời giải Bài 1]
Ngủ 60 giây là cả partition đứng lại, mọi email phía sau phải chờ. Vài email lỗi liền nhau là vượt `max.poll.interval.ms` (mặc định 5 phút), consumer bị loại khỏi group và gây rebalance.

`seek` lại cho tới khi đủ 30 phút là đọc đi đọc lại một message, tốn CPU mà vẫn chặn những message khác cùng partition.

Cách sửa: giữ Kafka cho `OrderPaid`. Email chuyển sang RabbitMQ, lỗi thì chờ một lúc rồi thử lại, quá số lần thì vào DLX. Nhắc thanh toán để job quét bảng đơn, hoặc message hẹn giờ của RabbitMQ. Nếu chỉ được giữ một broker thì dùng Kafka với retry topic không chặn (`@RetryableTopic` của Spring Kafka), còn nhắc thanh toán vẫn để job quét bảng.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| retention | /rɪˈten.ʃən/ | thời gian giữ message | "Kafka keeps events for seven days, so a new service can replay them." |
| replay | /ˈriː.pleɪ/ | đọc lại | "We replayed the topic from offset zero to rebuild the read model." |
| task queue | /tæsk kjuː/ | hàng đợi việc | "Emails go through a task queue with per-message retries." |
| priority queue | /praɪˈɔːr.ə.t̬i kjuː/ | queue có độ ưu tiên | "VIP jobs use a priority queue." |
| delayed delivery | /dɪˈleɪd dɪˈlɪv.ɚ.i/ | giao trễ | "Kafka has no delayed delivery, so reminders go through RabbitMQ." |
| managed service | /ˈmæn.ɪdʒd ˈsɝː.vɪs/ | dịch vụ được vận hành sẵn | "If the team can't run Kafka, a managed service changes the trade-off." |
