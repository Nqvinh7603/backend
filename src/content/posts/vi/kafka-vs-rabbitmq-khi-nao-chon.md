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

Quý này team có ba việc. Báo `OrderPaid` cho 5 service khác. Gửi 200.000 email mỗi ngày, cái nào lỗi thì thử lại cái đó. Nhắc khách thanh toán nếu 30 phút sau khi đặt vẫn chưa trả tiền. Một người muốn Kafka cho cả ba, một người muốn RabbitMQ, cuộc họp đã sang tiếng thứ hai.

Họp kiểu này hay sa vào chuyện cái nào nhanh hơn. Chia ra thì 200.000 email một ngày là hơn 2 message mỗi giây, dồn hết vào một giờ cũng chỉ khoảng 56. RabbitMQ chịu được hàng chục nghìn message mỗi giây, Kafka hàng trăm nghìn. Cái nào cũng thừa sức. Đi qua từng việc thì dễ chọn hơn.

## Dùng Kafka khi nhiều service cần đọc lại event

Năm service cùng cần biết đơn đã trả tiền. Vài tháng nữa có thêm service tích điểm, và nó muốn tính cả những đơn của tuần trước.

Kafka ghi message nối tiếp vào một log. Message nằm lại đó tới hết thời hạn lưu (retention, mặc định 7 ngày), có service đọc rồi cũng không mất. Mỗi service là một consumer group và tự nhớ mình đọc tới vị trí nào, con số đó gọi là offset. Service tích điểm vào sau thì đọc từ message cũ nhất còn lưu.

Với RabbitMQ, mỗi service có một hàng đợi riêng, gọi là queue, và message được chép vào từng queue. Service làm xong, báo lại (ack) là message bị xoá. Thêm service mới cũng không phải sửa bên gửi, nhưng queue mới chỉ có message từ lúc nó được nối vào.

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

Chạy hằng ngày thì hai đoạn này như nhau. Khác ở ngày đầu: đoạn trên tính được điểm cho 7 ngày đã qua, đoạn dưới chỉ tính được những đơn đến sau khi queue được nối vào. Vì vậy việc này mình chọn Kafka. Cũng nhờ đọc lại được mà việc chép thay đổi từ database sang công cụ tìm kiếm hay kho phân tích (CDC, thường làm bằng Debezium) hay chạy trên Kafka. Nhớ là Kafka chỉ giữ thứ tự bên trong một partition, nên hãy [dùng mã đơn làm key](https://steelreed.com/interview/messaging-kafka/kafka-message-key-partitioning/) để các event của cùng một đơn nằm chung chỗ. Team đang chạy RabbitMQ mà chỉ một chỗ cần đọc lại thì xem thử RabbitMQ Streams trước.

## Dùng RabbitMQ khi cần retry từng message

Email gửi xong thì không ai cần đọc lại. Cái cần ở đây là hai mươi worker cùng lấy việc, và một địa chỉ hỏng không bắt mấy nghìn email phía sau đứng chờ.

RabbitMQ hợp với việc này vì từng message được ack riêng. Giả sử email số 41 lỗi thì chỉ mình nó quay lại hàng đợi, lỗi quá số lần cho phép thì sang một chỗ riêng cho người xem, gọi là dead letter exchange (DLX). Từ bản 4.3, quorum queue còn tự giãn khoảng cách giữa các lần thử. Khách VIP cần đi trước thì có priority, chia hướng theo mẫu như `tenant.region.type` thì có [topic exchange](https://steelreed.com/posts/rabbitmq-exchange-queue-routing/).

Làm bằng Kafka thì phải tự lo nhiều hơn. Consumer group chỉ lưu offset đã đọc tới, không đánh dấu riêng được message 41, nên người ta dựng thêm vài topic chỉ để thử lại. Share group, dùng được trên production từ Kafka 4.2, đã cho ack từng message, nhưng vẫn không hẹn được là 5 phút nữa mới thử lại.

Nghe ai nói RabbitMQ dễ mất message thì xem họ đã dùng quorum queue và publisher confirm chưa. Có hai thứ đó là đủ bền cho việc này.

## Hẹn giờ gửi message bằng RabbitMQ hoặc job quét bảng

Kafka không có hẹn giờ giao. RabbitMQ thì tuỳ bản. Từ 4.4 (tháng 10/2026), gửi vào quorum queue kèm header `x-opt-delivery-time` là tới giờ đó consumer mới nhận được. Bản cũ hơn thì cho message nằm trong một queue không ai đọc, đặt TTL 30 phút, hết hạn nó đi qua DLX sang queue thật. Nhiều bài cũ chỉ cài plugin delayed message exchange; plugin đó đã ngừng bảo trì từ tháng 9/2026, đừng đưa vào hệ thống mới.

Trước khi làm, nghĩ tới người khách trả tiền ở phút 29. Message đã hẹn thì vẫn tới, nên consumer phải mở đơn ra xem đã trả chưa rồi mới nhắc. Vì vậy với riêng việc này, một job mỗi phút quét bảng đơn tìm đơn quá 30 phút chưa trả thường đơn giản hơn cả hai broker.

## Dùng bảng PostgreSQL với SKIP LOCKED khi tải nhỏ

Ở hệ thống nhỏ hơn, chừng 2.000 việc nền mỗi ngày và đã có PostgreSQL, mình sẽ để tất cả trong một bảng rồi cho worker lấy việc bằng [`FOR UPDATE SKIP LOCKED`](https://steelreed.com/interview/transactions/select-for-update-skip-locked/). Việc được ghi cùng transaction với đơn hàng, nên không có cảnh đơn lưu rồi mà message chưa gửi.

Về lại team ở đầu bài: Kafka cho `OrderPaid`, RabbitMQ cho email, nhắc thanh toán để job quét bảng. Chạy cả hai broker là bình thường nếu có người vận hành được. Không có thì giữ một cái, chấp nhận tự dựng phần nó thiếu, hoặc thuê bản managed.

```mermaid
flowchart TD
  A{"Cần đọc lại event cũ, hoặc nhiều nhóm đọc độc lập?"} -->|"có"| K["Kafka"]
  A -->|"không"| B{"Cần routing, delay, priority, việc làm một lần?"}
  B -->|"có"| R["RabbitMQ"]
  B -->|"không, vài nghìn việc/ngày"| D["Bảng DB + SKIP LOCKED"]
```

Bị hỏi "sao không dùng cái kia" lúc phỏng vấn thì bạn cứ đi theo sơ đồ này, số message mỗi giây để nói sau cùng.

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
