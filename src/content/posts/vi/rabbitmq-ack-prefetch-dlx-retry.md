---
title: "RabbitMQ: ack, prefetch, dead-letter exchange và retry có backoff"
description: "Một đơn mang mã tiền tệ sai làm consumer chạy 100% CPU và 50.000 message khác đứng chờ. Bắt đầu từ sự cố đó để hiểu ack, nack, dead-letter exchange, cách chờ rồi mới thử lại, và chọn prefetch bao nhiêu."
date: 2026-12-05
area: messaging
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [rabbitmq, ack, prefetch, dead-letter-exchange, retry, poison-message]
---

> Cụm bài **RabbitMQ**: [1. Exchange, binding và routing key](/posts/rabbitmq-exchange-queue-routing) · **2. Ack, prefetch, DLX và retry**

:::summary
Message lỗi mà cứ trả thẳng về queue thì nó quay lại ngay và ăn hết CPU. Lỗi do dữ liệu sai thì cất sang queue riêng cho người xem, lỗi do mạng hay đối tác thì chờ vài giây rồi thử lại, và luôn có giới hạn số lần. Prefetch quyết định mỗi worker được ôm bao nhiêu việc chưa xong, việc chậm thì để thấp.
:::

::::sheet
### Ghi nhớ
- Consumer ack sau khi xử lý xong, không ack lúc vừa nhận.
- Lỗi tạm thời thì retry có backoff, lỗi vĩnh viễn thì chuyển ngay sang DLQ.
- Prefetch thấp chia việc đều hơn, prefetch cao chạy nhanh hơn nhưng dễ dồn việc.
- Quorum queue có `x-delivery-limit`, mặc định 20 từ RabbitMQ 4.0. Vượt số đó mà không có DLX thì message bị xoá.
### Điểm phỏng vấn
- Consumer chết khi đang xử lý thì sao? → Message chưa ack được giao cho consumer khác, kèm cờ `redelivered=true`.
- Làm retry có backoff thế nào? → Dùng queue chờ có TTL và DLX trỏ về đúng queue cũ. Từ 4.3, quorum queue có sẵn delayed retry.
- Poison message là gì? → Là message xử lý lần nào cũng lỗi. Requeue nó làm tốn CPU và chặn queue.
### Lỗi thường gặp
- Để Spring AMQP requeue mặc định khi listener ném exception, nên lỗi vĩnh viễn lặp mãi.
- Cho DLX của queue chờ trỏ về exchange chính, nên service khác cũng nhận lại message.
- Đặt TTL theo từng message, nên message 60 s ở đầu queue chờ chặn message 1 s phía sau.
- Retry bằng `Thread.sleep` trong listener, nên consumer đứng chờ và cả queue chậm.
::::

Ai đó gửi event `OrderPaid` với mã tiền tệ `VND2`, một loại tiền không tồn tại, nên listener ném exception. RabbitMQ thấy chưa xong thì giao lại, listener lại ném. Bốn nghìn lần một giây, CPU 100%, và 50.000 message bình thường đứng chờ phía sau.

## Ack, nack và requeue trong RabbitMQ

**Spring AMQP mặc định trả message lỗi về lại queue, nên một lỗi vĩnh viễn sẽ lặp mãi trên queue classic.**

| Consumer làm gì | Message đi đâu |
| --- | --- |
| Ack | Xong, xoá khỏi queue |
| Chết trước khi ack | Giao cho consumer khác, kèm `redelivered=true` |
| Từ chối, `requeue=true` | Về lại queue, được giao lại gần như tức thì |
| Từ chối, `requeue=false` | Sang dead-letter exchange (DLX) nếu có khai báo, không thì bị bỏ |

Một việc có thể chạy hai lần, nên bước trừ tiền phải chịu được [xử lý trùng](https://steelreed.com/posts/idempotency-trong-he-thong-phan-tan/).

Message lần nào xử lý cũng lỗi gọi là poison message. Quorum queue từ RabbitMQ 4.0 dừng giao sau 20 lần bị trả lại. Không có DLX thì message bị xoá, mất luôn dữ liệu để kiểm tra.

## Retry có backoff bằng dead-letter exchange và TTL

**Lỗi tạm thời thì chuyển sang queue chờ rồi thử lại có giới hạn, lỗi vĩnh viễn thì cất ngay cho người xem.**

| Loại lỗi | Ví dụ | Xử lý |
| --- | --- | --- |
| Vĩnh viễn | Mã tiền tệ `VND2` | Sang queue parking lot, kèm cảnh báo |
| Tạm thời | Database timeout, đối tác trả 503 | Chờ rồi thử lại, có giới hạn |

```mermaid
flowchart LR
  Q["Queue orders"] --> C["Consumer"]
  C -->|"ack"| OK["Xoá khỏi queue"]
  C -->|"nack, requeue=false"| DLX{{"DLX"}}
  DLX --> W["Queue retry-10s (TTL)"]
  W -->|"hết TTL"| Q
  C -->|"quá 3 lần"| PL["Queue parking-lot"]
```

`retry-10s` không có consumer. Message nằm đủ 10 giây (TTL) thì hết hạn, và DLX của queue này đưa nó về `orders`. Đừng dùng `Thread.sleep` trong listener, vài message lỗi là cả consumer đứng im.

```java
@Bean Queue orders() {
    return QueueBuilder.durable("orders").quorum()
        .deadLetterExchange("").deadLetterRoutingKey("retry-10s").build();
}
@Bean Queue retry10s() {
    return QueueBuilder.durable("retry-10s").quorum().ttl(10_000)
        .deadLetterExchange("").deadLetterRoutingKey("orders").build();
}
```

- Chuỗi rỗng là default exchange, đưa message tới queue có tên trùng routing key. Trỏ về exchange chính thì mọi service khác bind vào đó cũng nhận lại message.
- Đặt TTL theo queue. RabbitMQ chỉ cho hết hạn ở đầu hàng, nên TTL theo message thì cái 60 giây chặn cái 1 giây đứng sau.

Listener chọn đường theo số lần đã chờ, nằm trong header `x-death`:

```java
@RabbitListener(queues = "orders", concurrency = "4")
void onOrder(OrderPaid event, @Header(name = "x-death", required = false)
             List<Map<String, ?>> death) {
    long waited = death == null ? 0 : (Long) death.get(0).get("count");
    try {
        billing.charge(event);                       // chạy xong bình thường là ack
    } catch (InvalidOrderException e) {
        parkingLot.send(event);                      // dữ liệu sai: cất đi, không thử lại
    } catch (Exception e) {
        if (waited >= 3) { parkingLot.send(event); return; }     // đủ rồi, chờ người xem
        throw new AmqpRejectAndDontRequeueException(e);          // sang retry-10s
    }
}
// application.yml
// spring.rabbitmq.listener.simple.prefetch: 20
// spring.rabbitmq.listener.simple.default-requeue-rejected: false   // mặc định là true
```

JSON hỏng thì lỗi trước khi vào `try`. Spring đẩy nó sang DLX, 10 giây sau nó quay lại, hỏng tiếp và bị bỏ hẳn, chỉ còn một dòng log. Cần giữ thì nhận `Message` thô rồi tự đổi trong `try`.

Dựng mới trên RabbitMQ 4.3 thì mình để quorum queue tự chờ, bỏ các queue chờ:

- `x-delayed-retry-type=failed`, `x-delayed-retry-min=10000`: nghỉ 10 giây, lần sau 20 giây, cứ thế tăng.
- Lỗi tạm thời requeue như thường, `x-delivery-limit` để 3, DLX trỏ sang parking lot.
- Cần Spring AMQP từ 4.0.6, 4.1.2 hoặc 4.2. Bản cũ trả bằng `nack`, broker 4.3 không đếm vào giới hạn.

## Chọn prefetch theo thời gian xử lý message

**Prefetch là số message giao trước cho một consumer, việc càng chậm thì càng phải để thấp.**

| Việc | Prefetch |
| --- | --- |
| Nhanh và đều, vài mili giây | 100 tới 300 (Spring AMQP mặc định 250) |
| Chậm hoặc lúc nhanh lúc chậm | 1 tới 10 |

Với 250 và việc xuất hoá đơn 5 giây, worker A giữ hơn 20 phút việc chưa làm, còn worker B mới khởi động lại không nhận được gì.

Quorum queue mặc định chờ ack 30 phút rồi giao cho người khác. Việc chạy hàng giờ thì ghi vào bảng, ack ngay, theo dõi trạng thái ở bảng.

## Bài tập

### Bài 1: Tìm nguyên nhân consumer RabbitMQ chạy 100% CPU

Dashboard cho thấy queue classic `orders` có 50.000 message, `redeliver rate` 4.000/s, `ack rate` bằng 0, CPU consumer 100%. Log lặp đi lặp lại `IllegalStateException: unknown currency VND2`. Spring AMQP để cấu hình mặc định. Chuyện gì đang xảy ra, 15 phút đầu bạn làm gì, và sửa gốc ở đâu?

::::deep[Lời giải Bài 1]
Có một poison message. Listener ném exception thường, Spring AMQP trả nó về queue, broker giao lại ngay. Ack bằng 0 trong khi redeliver rất cao là dấu hiệu dễ nhận nhất.

Trong 15 phút đầu, thêm DLX cho queue bằng policy để khỏi phải khai báo lại queue, đặt `default-requeue-rejected: false`, rồi khởi động lại consumer. Làm theo đúng thứ tự đó, vì đổi cấu hình khi chưa có DLX thì message hỏng bị xoá luôn. Sau đó 50.000 message kia sẽ tự chạy.

Sửa gốc là tách hai loại lỗi như trên, đặt cảnh báo khi parking lot có message, và chuyển sang quorum queue để có giới hạn số lần giao lại.
::::

Khi viết bằng Spring, phần cấu hình container và publisher có ở bài [Spring Kafka và Spring AMQP thực chiến](https://steelreed.com/posts/spring-kafka-spring-amqp-thuc-chien/).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| acknowledgement | /əkˈnɑː.lɪdʒ.mənt/ | xác nhận đã xử lý | "We ack only after the database commit." |
| requeue | /ˌriːˈkjuː/ | trả lại queue | "Requeueing a permanent failure creates a hot loop." |
| prefetch | /ˈpriː.fetʃ/ | số message nhận trước | "A prefetch of 20 kept slow jobs from piling up on one worker." |
| dead-letter exchange | /ded ˈlet̬.ɚ ɪksˈtʃeɪndʒ/ | exchange nhận message bị loại | "Rejected messages go to the dead-letter exchange." |
| backoff | /ˈbæk.ɑːf/ | giãn thời gian thử lại | "We retry with backoff: one, ten, then sixty seconds." |
| poison message | /ˈpɔɪ.zən ˈmes.ɪdʒ/ | message lỗi mãi | "One poison message pinned the consumer at full CPU." |
| parking lot | /ˈpɑːr.kɪŋ lɑːt/ | queue chờ người xem | "After three retries the message goes to a parking-lot queue." |
