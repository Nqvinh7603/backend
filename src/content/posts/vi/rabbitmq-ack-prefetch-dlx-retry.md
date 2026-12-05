---
title: "RabbitMQ: ack, prefetch, dead-letter exchange và retry có backoff"
description: "Xử lý message RabbitMQ an toàn: ack, nack và requeue, prefetch (QoS) chọn bao nhiêu, dead-letter exchange, mẫu retry có backoff bằng TTL + DLX, và cách chặn poison message trước khi nó đốt CPU."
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
```mermaid
flowchart LR
  Q["Queue orders"] --> C["Consumer"]
  C -->|"ack"| OK["Xoá khỏi queue"]
  C -->|"nack, requeue=false"| DLX{{"DLX"}}
  DLX --> W["Queue retry-10s (TTL)"]
  W -->|"hết TTL"| Q
  C -->|"quá 3 lần"| PL["Queue parking-lot"]
```

- **Ack** xong broker mới xoá message; consumer chết trước ack thì message được giao lại.
- `nack` + **requeue=true** với lỗi vĩnh viễn là vòng lặp vô tận: **poison message**.
- **Prefetch** giới hạn số message chưa ack mỗi consumer; Spring AMQP mặc định 250.
- **Dead-letter exchange** (DLX) nhận message bị từ chối, hết TTL hoặc tràn queue.
- Retry có backoff: queue chờ có TTL, hết hạn quay về queue chính; quá N lần thì vào parking lot.

**Đọc tiếp nếu:** một message lỗi làm consumer chạy 100% CPU, hoặc một worker ôm hết việc còn worker khác ngồi chơi.
:::

::::sheet
### Ghi nhớ
- Ack sau khi xử lý xong, không ack lúc nhận.
- Lỗi tạm thời: retry có backoff. Lỗi vĩnh viễn: DLQ ngay.
- Prefetch thấp: chia đều, chậm. Prefetch cao: nhanh, dễ dồn việc.
- Quorum queue có `x-delivery-limit` (RabbitMQ 4.0 mặc định 20).
### Điểm phỏng vấn
- Consumer chết khi đang xử lý? → Message chưa ack được giao lại cho consumer khác, cờ `redelivered=true`.
- Retry có backoff trong RabbitMQ? → TTL trên queue chờ + DLX trỏ về exchange chính.
- Poison message là gì? → Message lỗi mãi; requeue nó là đốt CPU và chặn queue.
### Lỗi thường gặp
- Spring AMQP mặc định requeue khi listener ném exception: lỗi vĩnh viễn thành vòng lặp.
- Một queue chờ với TTL theo từng message: message 60 s đứng đầu chặn message 1 s phía sau.
- Retry bằng `Thread.sleep` trong listener: giữ chỗ prefetch, cả queue chậm.
::::

## 1. Vấn đề

Một event `OrderPaid` có mã tiền tệ `VND2` không tồn tại. Listener ném exception, broker giao lại ngay, 4.000 lần/giây. CPU 100%, 50.000 message tốt phía sau đứng chờ. Cùng lúc, worker A đang giữ 250 message chưa ack, worker B rảnh.

## 2. Ý chính

Broker giữ message tới khi consumer **ack**. Consumer có ba lựa chọn:

| Lệnh | Kết quả | Dùng khi |
| --- | --- | --- |
| `ack` | xoá message | xử lý xong |
| `nack`, requeue=true | trả lại queue, giao lại ngay | lỗi rất ngắn (hiếm khi đúng) |
| `nack`/`reject`, requeue=false | xoá, hoặc gửi sang **DLX** nếu queue có cấu hình | lỗi vĩnh viễn, hoặc để retry trễ |

Không ack mà kênh đóng (consumer chết): message quay lại queue với `redelivered=true`. Nên xử lý phải **idempotent**.

**Prefetch** (`basic.qos`) là số message tối đa đã giao mà chưa ack. Thấp (1–10): việc chia đều, việc chậm không dồn vào một worker. Cao (100–300): thông lượng tốt với việc nhanh, đều.

### 2.1 Retry có backoff làm thế nào?

RabbitMQ không có "giao lại sau 10 giây" sẵn trong queue thường. Mẫu chuẩn:

1. Queue chính `orders` có `x-dead-letter-exchange=retry`.
2. Lỗi tạm thời: `reject` requeue=false → message sang queue chờ `retry-10s` có `x-message-ttl=10000`.
3. Queue chờ có DLX trỏ về exchange chính: hết TTL, message quay về `orders`.
4. Đọc header `x-death` (đếm số lần): quá 3 lần thì gửi sang **parking lot** để người xem.

Backoff tăng dần dùng nhiều queue chờ: `retry-1s`, `retry-10s`, `retry-60s`. TTL đặt **theo queue**, vì TTL theo message chỉ hết hạn khi message đứng đầu.

Xem mô phỏng: [RabbitMQ: retry có độ trễ và dead-letter queue](/architecture/rabbitmq-dlx-retry/).

| Loại lỗi | Ví dụ | Xử lý |
| --- | --- | --- |
| Tạm thời | DB timeout, 503 từ đối tác | retry có backoff, tối đa N lần |
| Vĩnh viễn | JSON sai, vi phạm validation | DLQ ngay, không retry |

## 3. Trong Java

Spring AMQP: chặn requeue mặc định, phân loại lỗi.

```java
@RabbitListener(queues = "orders", concurrency = "4")
void onOrder(OrderPaid event, @Header(name = "x-death", required = false)
             List<Map<String, ?>> death) {
    long attempts = death == null ? 0 : (Long) death.get(0).get("count");
    try {
        billing.charge(event);                       // ack tự động khi trả về bình thường
    } catch (InvalidOrderException e) {
        parkingLot.send(event);                      // lỗi vĩnh viễn: không retry
    } catch (TransientException e) {
        if (attempts >= 3) { parkingLot.send(event); return; }   // ack, chờ người xem
        throw new AmqpRejectAndDontRequeueException(e);          // → DLX → retry-10s
    }
}
// application.yml
// spring.rabbitmq.listener.simple.prefetch: 20
// spring.rabbitmq.listener.simple.default-requeue-rejected: false   // mặc định true: vòng lặp
```

Ngôn ngữ khác: Go/Node.js gọi `Nack(requeue=false)` rồi để DLX lo, cùng mẫu.

::::deep[Delivery limit, consumer timeout và delayed exchange]
- Quorum queue đếm số lần giao lại; quá **`x-delivery-limit`** thì message bị bỏ hoặc sang DLX. Từ RabbitMQ 4.0 mặc định là 20: lưới an toàn cho poison message, không thay cho phân loại lỗi.
- **Consumer timeout** (mặc định 30 phút): giữ message chưa ack quá lâu thì broker đóng kênh và giao lại. Việc chạy hàng giờ nên ack sớm và lưu trạng thái riêng.
- Plugin **delayed message exchange** cho delay theo từng message, nhưng lưu trên một node, không sao chép: không hợp cho hàng triệu message hay dữ liệu quan trọng.
- Lỗi chuyển đổi message (JSON sai, `MessageConversionException`) Spring AMQP đã coi là lỗi vĩnh viễn và không requeue; exception nghiệp vụ thường thì có.
- `spring.rabbitmq.listener.simple.retry.enabled=true` retry **trong bộ nhớ**, chặn thread và giữ chỗ prefetch; chỉ hợp cho retry vài trăm ms.
::::

## 4. Làm việc với AI

**Giao cho AI:** khai báo queue chính, queue chờ, DLX, parking lot và test Testcontainers ném lỗi 4 lần.

**Tự kiểm trong code AI viết:**

- [ ] `default-requeue-rejected: false` hoặc ném `AmqpRejectAndDontRequeueException`.
- [ ] Lỗi vĩnh viễn đi thẳng DLQ, không qua retry.
- [ ] Có giới hạn số lần retry (đọc `x-death` hoặc `x-delivery-limit`).
- [ ] Không `Thread.sleep` trong listener.
- [ ] Prefetch đặt rõ, phù hợp thời gian xử lý mỗi message.

## 5. Bài tập

### Bài 1: Đọc sự cố CPU 100%

Dashboard: queue `orders` có 50.000 message, `redeliver rate` 4.000/s, `ack rate` 0, CPU consumer 100%. Log lặp `IllegalStateException: unknown currency VND2`. Cấu hình Spring AMQP mặc định. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 1]
- **Chẩn đoán:** một poison message (mã tiền tệ sai). Listener ném exception thường, Spring AMQP mặc định requeue, broker giao lại ngay. Nó chiếm đầu queue và CPU; message tốt không được xử lý.
- **15 phút:** đặt `default-requeue-rejected: false` và thêm DLX cho queue (policy, không cần redeploy queue), restart consumer; message hỏng sang DLQ.
- **Sửa gốc:** phân loại lỗi (validation → DLQ ngay; timeout → retry có backoff), cảnh báo khi DLQ có message, dùng quorum queue để có `x-delivery-limit` làm lưới an toàn.
::::

## Tóm tắt

- Ack sau khi xử lý xong; consumer chết thì message được giao lại.
- Requeue lỗi vĩnh viễn là poison message đốt CPU.
- Prefetch là số message chưa ack mỗi consumer: thấp thì đều, cao thì nhanh.
- Retry có backoff = queue chờ có TTL + DLX về queue chính, đếm bằng `x-death`.
- Quá số lần thì parking lot, có cảnh báo.

Đọc thêm: [Spring Kafka và Spring AMQP thực chiến](/posts/spring-kafka-spring-amqp-thuc-chien).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| acknowledgement | /əkˈnɑː.lɪdʒ.mənt/ | xác nhận đã xử lý | "We ack only after the database commit." |
| requeue | /ˌriːˈkjuː/ | trả lại queue | "Requeueing a permanent failure creates a hot loop." |
| prefetch | /ˈpriː.fetʃ/ | số message nhận trước | "A prefetch of 20 kept slow jobs from piling up on one worker." |
| dead-letter exchange | /ded ˈlet̬.ɚ ɪksˈtʃeɪndʒ/ | exchange nhận message bị loại | "Rejected messages go to the dead-letter exchange." |
| backoff | /ˈbæk.ɑːf/ | giãn thời gian thử lại | "We retry with backoff: one, ten, then sixty seconds." |
| poison message | /ˈpɔɪ.zən ˈmes.ɪdʒ/ | message lỗi mãi | "One poison message pinned the consumer at full CPU." |
| parking lot | /ˈpɑːr.kɪŋ lɑːt/ | queue chờ người xem | "After three attempts the message goes to a parking-lot queue." |
