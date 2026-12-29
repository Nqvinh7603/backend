---
title: "RabbitMQ: exchange, binding, routing key và khi nào chọn thay Kafka"
description: "Ba nghìn file PDF chặn đường email đặt lại mật khẩu vì mọi việc đi chung một queue. Đi theo một message từ lúc gửi tới lúc vào đúng queue, xem nó lạc mất ở đâu khi gõ sai routing key, và lúc nào nên chọn RabbitMQ thay Kafka."
date: 2026-12-05
area: messaging
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [rabbitmq, exchange, routing-key, quorum-queue, message-broker]
---

> Cụm bài **RabbitMQ**: **1. Exchange, binding và routing key** · [2. Ack, prefetch, DLX và retry](/posts/rabbitmq-ack-prefetch-dlx-retry)

:::summary
Bên gửi không gửi thẳng vào queue. Nó đưa message cho exchange kèm một routing key, rồi các binding quyết định queue nào nhận được bản sao. Muốn mỗi service nhận đủ thì cho mỗi service một queue riêng, và bật `mandatory` để gõ sai routing key còn có dấu vết.
:::

::::sheet
### Ghi nhớ
- Producer gửi vào exchange, binding chọn queue, consumer đọc từ queue.
- Với default exchange `""`, routing key chính là tên queue.
- Trong topic exchange, `order.*` khớp `order.paid`, không khớp `order.paid.vn`; `order.#` khớp cả hai.
- Để không mất message, dùng quorum queue và publisher confirm.
### Điểm phỏng vấn
- Exchange khác queue thế nào? → Exchange chỉ định tuyến, queue mới lưu message.
- Consumer mới cần nhận mọi event thì sao? → Tạo queue riêng rồi bind vào exchange, không dùng chung queue.
- Khi nào chọn RabbitMQ thay Kafka? → Khi cần task queue, routing linh hoạt, hẹn giờ, ưu tiên hoặc request/reply.
### Lỗi thường gặp
- Cho hai service đọc chung một queue, nên mỗi message chỉ tới một bên.
- Không bật `mandatory`, nên gõ sai routing key thì mất message mà không có log.
- Dùng classic queue cho dữ liệu tiền, nên message chỉ nằm trên một node, hỏng ổ đĩa là mất.
::::

Shop của bạn đẩy khoảng 20.000 việc nền mỗi giờ vào RabbitMQ: gửi email, xuất hoá đơn PDF, đồng bộ kho. Tất cả nằm chung một queue tên `jobs`. Chiều nay kế toán bấm xuất 3.000 hoá đơn một lượt, và khách bấm "quên mật khẩu" phải đợi 10 phút mới thấy email.

Thêm worker thì đỡ được hôm nay. Lần sau kế toán xuất 10.000 hoá đơn là lại như cũ, vì email vẫn phải xếp hàng sau PDF. Cần tách ra, mà đừng bắt code đặt hàng phải biết phía sau có những queue nào.

## Exchange, binding và routing key trong RabbitMQ

RabbitMQ có sẵn cơ chế cho việc này. Bên gửi luôn gửi message vào một exchange, kèm một chuỗi gọi là routing key. Exchange đọc routing key rồi chuyển message tới queue phù hợp, bản thân nó không lưu message nào. Luật cho biết routing key nào thì vào queue nào gọi là binding.

Với các việc nền ở trên, một exchange kiểu direct là đủ. Kiểu này so khớp đúng từng chữ: key `email` vào queue email, key `pdf` vào queue PDF. Mỗi queue có worker riêng, kế toán xuất bao nhiêu hoá đơn cũng không chạm tới email. Mai này thêm việc gửi SMS thì thêm một queue và một binding.

Có lẽ bạn từng gọi `convertAndSend("jobs", payload)` và thấy message vào thẳng queue `jobs`. Đó là nhờ default exchange, nó tự hiểu routing key là tên queue.

## Topic exchange: ký tự * và # trong binding

Khi event có nhiều chiều, ví dụ loại sự kiện và quốc gia, người ta ghép chúng thành routing key ngăn bằng dấu chấm rồi dùng exchange kiểu topic. Billing chỉ cần đơn đã trả tiền, audit thì cần mọi thứ về đơn hàng:

```mermaid
flowchart LR
  P["Producer"] -->|"key order.paid.vn"| X{{"Exchange orders (topic)"}}
  X -->|"order.paid.*"| Q1["Queue billing"]
  X -->|"order.#"| Q2["Queue audit"]
  X -.->|"không khớp"| Q3["Queue shipping"]
  Q1 --> C1["Consumer"]
  Q2 --> C2["Consumer"]
```

Trong binding, `*` thay cho đúng một chữ, `#` thay cho bao nhiêu chữ cũng được, kể cả không có chữ nào. Vì vậy `order.paid.*` bắt được `order.paid.vn` nhưng bỏ qua `order.paid`, còn `order.#` bắt cả hai. Lỗi routing hay nằm ở chỗ đếm chữ này: hôm trước key có hai chữ, hôm nay ai đó thêm mã quốc gia vào, và một queue ngừng nhận message mà không có lỗi nào.

```java
@Bean TopicExchange orders() { return new TopicExchange("orders"); }
@Bean Queue billing() { return QueueBuilder.durable("billing").quorum().build(); }
@Bean Binding billingBinding() {
    return BindingBuilder.bind(billing()).to(orders()).with("order.paid.*");
}

// cần spring.rabbitmq.publisher-returns: true, thiếu thì returns callback không bao giờ chạy
rabbit.setMandatory(true);                      // không route được thì trả về, không bỏ im lặng
rabbit.setReturnsCallback(r -> log.warn("unroutable {}", r.getRoutingKey()));
rabbit.convertAndSend("orders", "order.paid.vn", event);   // → billing
rabbit.convertAndSend("orders", "order.created.vn", event); // → không vào billing
```

Còn hai kiểu nữa. Fanout bỏ qua routing key và gửi cho mọi queue đã nối vào, hợp với việc báo tất cả instance xoá cache. Headers thì so theo header, hiếm khi cần tới.

## Queue riêng cho mỗi service cần nhận đủ event

Billing chạy ổn, rồi team kho cũng muốn biết đơn đã trả tiền. Họ cho service của mình đọc luôn queue `billing`. Chạy thử vài đơn thì thấy có nhận. Lên production, một nửa số đơn không trừ kho, nửa kia không xuất hoá đơn.

Nhiều consumer trên một queue thì chia nhau việc, mỗi message chỉ tới một người. Bốn worker PDF cùng đọc queue `pdf` là dùng đúng tính chất này. Hai service khác nhau đều cần đủ event thì mỗi bên phải có queue riêng, cùng bind vào exchange `orders`. Bên gửi không phải sửa gì.

## Tránh mất message: mandatory, quorum queue, publisher confirm

Gõ nhầm `order.piad.vn`, message tới exchange, không khớp binding nào, và bị bỏ. Không có exception, không có log. Hai dòng `mandatory` và `ReturnsCallback` trong đoạn code trên là để bắt chuyện đó: message không có chỗ đi được trả lại cho bên gửi. Nhớ bật cả `spring.rabbitmq.publisher-returns`, thiếu nó thì callback không được gọi.

Còn message đã vào đúng queue mà broker sập thì sao? Muốn message còn sau khi broker chạy lại thì nên dùng quorum queue. Loại queue này chép message sang nhiều node, thường là ba, và luôn ghi xuống đĩa. Với classic queue thì queue phải durable và message phải là persistent, Spring AMQP mặc định gửi message persistent. Ngoài ra, bên gửi phải chờ broker báo đã ghi xong, gọi là publisher confirm, bật bằng `publisher-confirm-type: correlated`. Thiếu publisher confirm thì app vẫn coi như đã gửi xong, kể cả khi mạng đứt và message chưa tới broker.

## Khi nào chọn RabbitMQ, khi nào chọn Kafka

RabbitMQ hợp với việc cần định tuyến tới đúng queue và xoá message sau khi làm xong. Việc cần hẹn giờ, cần ưu tiên, cần thử lại riêng từng cái cũng nên dùng RabbitMQ, và nó xử lý được vài chục nghìn message mỗi giây. Khi có service cần đọc lại event của tuần trước thì hãy nghĩ tới Kafka. Bài [chọn Kafka hay RabbitMQ](https://steelreed.com/posts/kafka-vs-rabbitmq-khi-nao-chon/) đi qua từng tình huống.

## Bài tập

### Bài 1: Sửa binding của topic exchange do AI viết

AI viết: "Exchange `notify` kiểu topic, queue `sms` bind `user.*`, queue `email` bind `user.*`. Gửi `user.signup.vip` sẽ tới cả hai queue." Có đúng không? Sửa sao cho `sms` chỉ nhận khách VIP, còn `email` nhận mọi sự kiện của user?

::::deep[Lời giải Bài 1]
Không đúng. `user.*` chỉ khớp key có hai chữ, `user.signup.vip` có ba. Message không vào queue nào và bị bỏ mà không báo.

Cho `email` bind `user.#`, cho `sms` bind `user.*.vip`. Bật thêm `mandatory` để lần sau gõ sai key còn thấy trong log. Kiểm bằng cách gửi `user.signup` và `user.signup.vip` rồi đếm message ở từng queue: `email` có hai, `sms` có một.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| exchange | /ɪksˈtʃeɪndʒ/ | bộ định tuyến message | "The exchange routes messages; only queues store them." |
| binding | /ˈbaɪn.dɪŋ/ | luật nối exchange với queue | "Each service binds its own queue to the orders exchange." |
| routing key | /ˈruː.t̬ɪŋ kiː/ | khoá định tuyến | "The routing key encodes the event type and the region." |
| fanout | /ˈfæn.aʊt/ | phát tới mọi queue | "We use a fanout exchange to evict caches on every instance." |
| quorum queue | /ˈkwɔːr.əm kjuː/ | queue sao chép bằng Raft | "Payment queues are quorum queues replicated across three nodes." |
| publisher confirm | /ˈpʌb.lɪ.ʃɚ kənˈfɝːm/ | broker xác nhận đã nhận | "We only mark the outbox row sent after the publisher confirm." |
| unroutable | /ʌnˈruː.t̬ə.bəl/ | không route được | "Unroutable messages are dropped unless the mandatory flag is set." |
