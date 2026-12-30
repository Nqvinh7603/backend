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

Shop của bạn đẩy khoảng 20.000 việc nền mỗi giờ vào một queue RabbitMQ tên `jobs`: gửi email, xuất hoá đơn PDF, đồng bộ kho. Chiều nay kế toán xuất 3.000 hoá đơn một lượt, và khách bấm "quên mật khẩu" phải đợi 10 phút mới thấy email. Thêm worker thì email vẫn phải xếp hàng sau PDF. Cần tách ra, mà code đặt hàng không phải biết phía sau có những queue nào.

## Exchange, binding và routing key trong RabbitMQ

**Bên gửi đưa message vào exchange kèm routing key, và exchange chuyển nó tới queue phù hợp. Nhờ vậy thêm queue không phải sửa bên gửi.**

| Tên | Là gì |
| --- | --- |
| Exchange | Nơi nhận message rồi chuyển đi, không lưu lại |
| Routing key | Chuỗi gửi kèm message |
| Binding | Luật: routing key nào vào queue nào |

Với các việc nền ở trên, exchange kiểu direct là đủ. Nó so khớp đúng từng chữ: key `email` vào queue email, key `pdf` vào queue PDF, mỗi queue có worker riêng.

`convertAndSend("jobs", payload)` vào thẳng queue `jobs` là nhờ default exchange, nó hiểu routing key là tên queue.

## Topic exchange: ký tự * và # trong binding

**Exchange kiểu topic so khớp theo mẫu: `*` thay đúng một chữ, `#` thay bao nhiêu chữ cũng được, kể cả không có.**

Routing key gồm nhiều chữ ngăn bằng dấu chấm, ví dụ loại sự kiện và quốc gia:

```mermaid
flowchart LR
  P["Producer"] -->|"key order.paid.vn"| X{{"Exchange orders (topic)"}}
  X -->|"order.paid.*"| Q1["Queue billing"]
  X -->|"order.#"| Q2["Queue audit"]
  X -.->|"không khớp"| Q3["Queue shipping"]
  Q1 --> C1["Consumer"]
  Q2 --> C2["Consumer"]
```

| Binding | `order.paid.vn` | `order.paid` |
| --- | --- | --- |
| `order.paid.*` | Khớp | Không |
| `order.#` | Khớp | Khớp |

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

Ai đó thêm mã quốc gia vào key là số chữ thay đổi, và một queue có thể ngừng nhận message mà không có lỗi nào.

Còn hai kiểu nữa. Fanout bỏ qua routing key và gửi cho mọi queue đã nối, hợp với việc báo tất cả instance xoá cache. Headers so theo header, hiếm khi cần.

## Queue riêng cho mỗi service cần nhận đủ event

**Nhiều consumer trên một queue thì chia nhau message. Hai service đều cần đủ event thì mỗi bên phải có queue riêng.**

| Trường hợp | Cách nối |
| --- | --- |
| Bốn worker PDF chia nhau việc | Cùng đọc queue `pdf` |
| Billing và kho đều cần đơn đã trả tiền | Mỗi bên một queue, cùng bind vào exchange `orders`, bên gửi không phải sửa |

Nếu kho đọc chung queue `billing`, thử vài đơn vẫn thấy có nhận. Lên production, một nửa số đơn không trừ kho, nửa kia không xuất hoá đơn.

## Tránh mất message: mandatory, quorum queue, publisher confirm

**Message có thể mất ở ba chỗ: không khớp binding nào, chưa tới broker, và lúc broker sập. Mỗi chỗ cần một thiết lập riêng.**

| Mất vì | Cách chặn |
| --- | --- |
| Gõ nhầm `order.piad.vn`, không khớp binding nào, bị bỏ mà không có log | `mandatory` và `ReturnsCallback` trả message lại cho bên gửi. Phải bật cả `spring.rabbitmq.publisher-returns` |
| Broker sập | Quorum queue: chép sang nhiều node, thường là ba, và luôn ghi xuống đĩa |
| Mạng đứt, message chưa tới broker mà app coi như đã gửi | Publisher confirm: chờ broker báo đã ghi xong, bật bằng `publisher-confirm-type: correlated` |

Dùng classic queue thì queue phải durable và message phải persistent. Spring AMQP mặc định gửi message persistent.

## Khi nào chọn RabbitMQ, khi nào chọn Kafka

**Việc cần định tuyến và xoá sau khi làm xong thì chọn RabbitMQ. Cần đọc lại event cũ thì nghĩ tới Kafka.**

- RabbitMQ: thêm việc cần hẹn giờ, ưu tiên, thử lại riêng từng cái. Nó xử lý được vài chục nghìn message mỗi giây.
- Kafka: có service cần đọc lại event của tuần trước.

Bài [chọn Kafka hay RabbitMQ](https://steelreed.com/posts/kafka-vs-rabbitmq-khi-nao-chon/) đi qua từng tình huống.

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
