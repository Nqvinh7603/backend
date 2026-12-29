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

Ai đó gửi vào hệ thống một event `OrderPaid` với mã tiền tệ `VND2`. Không có loại tiền nào như vậy, nên listener ném exception. RabbitMQ thấy chưa xong thì giao lại, listener lại ném. Bốn nghìn lần một giây, CPU 100%, và 50.000 message bình thường đứng chờ phía sau.

Listener ném exception như vậy là đúng. Hệ thống còn thiếu cấu hình cho biết message lỗi phải được chuyển đi đâu.

## Ack, nack và requeue trong RabbitMQ

RabbitMQ giữ message cho tới khi consumer báo đã xong, gọi là ack. Consumer chết giữa chừng, chưa kịp ack, thì message được giao cho consumer khác kèm cờ `redelivered=true`. Nhờ vậy mà không mất việc, và cũng vì vậy mà một việc có thể chạy hai lần, nên bước trừ tiền phải chịu được [xử lý trùng](https://steelreed.com/posts/idempotency-trong-he-thong-phan-tan/).

Khi không xử lý được, consumer từ chối message và chọn một trong hai đường. `requeue=true` trả nó về queue, và nó được giao lại gần như tức thì. `requeue=false` thì bỏ nó đi, hoặc chuyển sang dead-letter exchange (DLX) nếu queue có khai báo.

Spring AMQP mặc định đi đường thứ nhất mỗi khi listener ném exception. Với queue classic, vòng lặp đó không có điểm dừng, một message như vậy gọi là poison message. Quorum queue thì có giới hạn: từ RabbitMQ 4.0, message bị trả lại quá 20 lần sẽ không được giao nữa. Lúc đó, nếu queue có DLX thì message được chuyển sang DLX. Nếu không có, message bị xoá, và bạn mất luôn đơn `VND2` mà không còn dữ liệu để kiểm tra.

## Retry có backoff bằng dead-letter exchange và TTL

Trước khi retry, cần phân biệt hai loại lỗi. Mã tiền tệ `VND2` thử lại bao nhiêu lần cũng vẫn sai. Lỗi vĩnh viễn như vậy đi thẳng sang một queue riêng, thường đặt tên là parking lot, kèm cảnh báo để có người mở ra xem. Còn database timeout hay đối tác trả 503 thì vài giây nữa có thể hết, đáng thử lại, miễn là có khoảng nghỉ và có giới hạn.

Đừng nghỉ bằng `Thread.sleep` trong listener, vì vài message lỗi là cả consumer đứng im. Hãy chuyển message sang một queue khác để chờ.

```mermaid
flowchart LR
  Q["Queue orders"] --> C["Consumer"]
  C -->|"ack"| OK["Xoá khỏi queue"]
  C -->|"nack, requeue=false"| DLX{{"DLX"}}
  DLX --> W["Queue retry-10s (TTL)"]
  W -->|"hết TTL"| Q
  C -->|"quá 3 lần"| PL["Queue parking-lot"]
```

`retry-10s` là một queue không có consumer nào. Message vào đó, nằm đủ 10 giây (TTL) thì hết hạn, và DLX của chính queue này đưa nó về lại `orders`.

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

Chuỗi rỗng là default exchange, nó đưa message tới đúng queue có tên trùng routing key. Nhiều hướng dẫn cho queue chờ trỏ về exchange chính. Làm vậy thì mọi service khác cùng bind vào exchange đó cũng nhận lại message, dù lần đầu chúng đã xử lý ổn.

Đặt TTL theo queue, đừng đặt theo từng message, vì RabbitMQ chỉ cho hết hạn khi message đứng ở đầu hàng. Một message 60 giây sẽ chặn cái 1 giây đứng sau nó.

Phần còn lại là listener chọn đường. Số lần đã chờ nằm trong header `x-death`:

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

Có một loại lỗi không vào tới `try`: JSON hỏng thì nổ ngay lúc Spring đổi message thành `OrderPaid`. Spring coi đó là lỗi vĩnh viễn và đẩy sang DLX. Với cách dựng này, 10 giây sau nó quay lại, lại hỏng, và lần này Spring bỏ hẳn, chỉ để lại một dòng log. Nếu cần giữ những message như vậy thì nhận `Message` thô rồi tự đổi trong `try`.

Từ RabbitMQ 4.3, quorum queue biết tự chờ. Đặt `x-delayed-retry-type=failed` và `x-delayed-retry-min=10000` thì message bị trả lại nghỉ 10 giây, lần sau 20 giây, cứ thế tăng. Lỗi tạm thời cứ requeue như thường, `x-delivery-limit` để 3, DLX trỏ sang parking lot, và mấy queue chờ bỏ đi được. Dựng mới thì mình chọn cách này, với Spring AMQP từ 4.0.6, 4.1.2 hoặc 4.2. Bản cũ hơn trả message bằng `nack`, thứ mà broker 4.3 không còn đếm vào giới hạn.

## Chọn prefetch theo thời gian xử lý message

Broker không đợi ack xong một message rồi mới giao message tiếp. Nó giao trước nhiều message, tối đa bằng prefetch, và Spring AMQP mặc định là 250. Việc nào cũng mất vài mili giây thì con số đó tốt. Việc xuất hoá đơn mất 5 giây thì worker A đang giữ hơn 20 phút việc chưa làm, trong khi worker B mới khởi động lại không nhận được message nào.

Việc chậm hoặc lúc nhanh lúc chậm thì để từ 1 tới 10. Việc nhanh và đều thì 100 tới 300. Đừng quên thời hạn ack: quorum queue mặc định chờ 30 phút, quá đó thì lấy message lại giao cho người khác. Việc chạy hàng giờ nên ghi vào bảng, ack ngay, rồi theo dõi trạng thái ở bảng.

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
