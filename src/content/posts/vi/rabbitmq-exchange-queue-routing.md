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
- Producer → exchange → (binding) → queue → consumer.
- Default exchange `""`: routing key chính là tên queue.
- Topic: `order.*` khớp `order.paid`, không khớp `order.paid.vn`; `order.#` khớp cả hai.
- Bền: quorum queue + message persistent + publisher confirm.
### Điểm phỏng vấn
- Exchange khác queue? → Exchange chỉ routing, không lưu; queue mới lưu message.
- Thêm consumer mới nhận mọi event? → Tạo queue riêng, bind vào exchange; không dùng chung queue.
- Khi nào RabbitMQ hơn Kafka? → Task queue, routing linh hoạt, delay, priority, request/reply.
### Lỗi thường gặp
- Hai service đọc chung một queue để "cùng nhận": thực ra chia nhau, mỗi message một bên.
- Không bật `mandatory`, routing key gõ sai, message mất mà không log nào.
- Dùng classic queue cho dữ liệu tiền: message chỉ nằm trên một node, hỏng ổ đĩa là mất.
::::

Shop của bạn đẩy khoảng 20.000 việc nền mỗi giờ vào RabbitMQ: gửi email, xuất hoá đơn PDF, đồng bộ kho. Tất cả nằm chung một queue tên `jobs`. Chiều nay kế toán bấm xuất 3.000 hoá đơn một lượt, và khách bấm "quên mật khẩu" phải đợi 10 phút mới thấy email.

Thêm worker thì đỡ được hôm nay. Lần sau kế toán xuất 10.000 hoá đơn là lại như cũ, vì email vẫn phải xếp hàng sau PDF. Cần tách ra, mà đừng bắt code đặt hàng phải biết phía sau có những queue nào.

## Exchange là người chia thư

RabbitMQ đã tính sẵn chuyện này. Bên gửi luôn gửi vào một exchange, kèm một chuỗi gọi là routing key. Exchange giống người chia thư ở bưu cục: đọc địa chỉ rồi bỏ vào đúng ô, bản thân không giữ lá nào. Ô ở đây là queue, và luật "địa chỉ này thì vào ô kia" gọi là binding.

Với đống việc ở trên, một exchange kiểu direct là đủ. Kiểu này so khớp đúng từng chữ: key `email` vào queue email, key `pdf` vào queue PDF. Mỗi queue có worker riêng, kế toán xuất bao nhiêu hoá đơn cũng không chạm tới email. Mai này thêm việc gửi SMS thì thêm một queue và một binding.

Có lẽ bạn từng gọi `convertAndSend("jobs", payload)` và thấy message vào thẳng queue `jobs`. Đó là nhờ default exchange, nó tự hiểu routing key là tên queue.

## Đọc order.paid.vn từng chữ một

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

Trong binding, `*` thay cho đúng một chữ, `#` thay cho bao nhiêu chữ cũng được, kể cả không có chữ nào. Vì vậy `order.paid.*` bắt được `order.paid.vn` nhưng bỏ qua `order.paid`, còn `order.#` bắt cả hai. Lỗi routing hay nằm ở chỗ đếm chữ này: hôm trước key có hai chữ, hôm nay ai đó thêm mã quốc gia vào, và một queue lặng lẽ ngừng nhận.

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

## Hai service đọc chung một queue

Billing chạy ổn, rồi team kho cũng muốn biết đơn đã trả tiền. Họ cho service của mình đọc luôn queue `billing`. Chạy thử vài đơn thì thấy có nhận. Lên production, một nửa số đơn không trừ kho, nửa kia không xuất hoá đơn.

Nhiều consumer trên một queue thì chia nhau việc, mỗi message chỉ tới một người. Bốn worker PDF cùng đọc queue `pdf` là dùng đúng tính chất này. Hai service khác nhau đều cần đủ event thì mỗi bên phải có queue riêng, cùng bind vào exchange `orders`. Bên gửi không phải sửa gì.

## Message mất mà không ai báo

Gõ nhầm `order.piad.vn`, message tới exchange, không khớp binding nào, và bị bỏ. Không có exception, không có log. Hai dòng `mandatory` và `ReturnsCallback` trong đoạn code trên là để bắt chuyện đó: message không có chỗ đi được trả lại cho bên gửi. Nhớ bật cả `spring.rabbitmq.publisher-returns`, thiếu nó thì callback nằm yên.

Còn message đã vào đúng queue mà broker sập thì sao? Muốn nó còn đó thì queue phải là quorum queue, được chép sang nhiều node, thường là ba. Message phải là persistent, Spring AMQP mặc định đã vậy. Và bên gửi phải chờ broker báo đã ghi xong, gọi là publisher confirm, bật bằng `publisher-confirm-type: correlated`. Bỏ cái cuối thì app của bạn vẫn tưởng đã gửi, trong khi mạng đứt giữa đường.

## Lúc nào thì sang Kafka

Mọi thứ ở trên xoay quanh việc chia hướng và làm xong thì xoá. Việc cần hẹn giờ, cần ưu tiên, cần thử lại riêng từng cái cũng hợp với RabbitMQ, và vài chục nghìn message mỗi giây nó vẫn gánh được. Khi có service cần đọc lại event của tuần trước thì hãy nghĩ tới Kafka. Bài [chọn Kafka hay RabbitMQ](https://steelreed.com/posts/kafka-vs-rabbitmq-khi-nao-chon/) đi qua từng tình huống.

## Bài tập

### Bài 1: Duyệt routing AI viết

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
