---
title: "Spring Kafka và Spring AMQP thực chiến: listener, xử lý lỗi, transaction, concurrency và test"
description: "Database lỗi hai giây lúc 3 giờ sáng, 1.200 đơn không được tính tiền và chỉ còn một dòng log. Mặc định của @KafkaListener và @RabbitListener khi gặp lỗi, cách cấu hình để message không biến mất, và bốn test nên có trước khi lên production."
date: 2026-12-05
area: messaging
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [spring-kafka, spring-amqp, kafka-listener, rabbit-listener, error-handling, testcontainers]
---

:::summary
Listener ném exception thì Spring Kafka thử lại 10 lần liền tay rồi bỏ qua message, còn Spring AMQP trả nó về queue và nhận lại ngay lập tức. Cả hai mặc định đều không dùng được cho đơn hàng. Hãy khai rõ: chờ bao lâu giữa các lần thử, lỗi nào khỏi thử, và message hỏng đi về đâu. Listener ghi database thì vẫn phải tự chống trùng, `@Transactional` không lo phần đó.
:::

::::sheet
### Ghi nhớ
- Kafka cần `DefaultErrorHandler` có `DeadLetterPublishingRecoverer` và backoff tăng dần.
- RabbitMQ cần `default-requeue-rejected: false` và DLX.
- DLT cần ít nhất bằng số partition của topic gốc.
- Test bất đồng bộ bằng Awaitility, đừng dùng `Thread.sleep`.
### Điểm phỏng vấn
- Listener ném exception thì sao? → Kafka thử 10 lần rồi bỏ qua. RabbitMQ giao lại mãi, riêng quorum queue dừng sau 20 lần.
- `@Transactional` trên listener có exactly-once không? → Không, nó chỉ lo phần database, listener vẫn phải chống trùng.
- `concurrency=12` với 6 partition thì sao? → Sáu thread không có việc, muốn nhanh hơn thì tăng partition.
### Lỗi thường gặp
- Chờ retry hàng phút trong listener Kafka làm partition đứng yên, dễ gây rebalance.
- Dùng `@RetryableTopic` cho luồng cần đúng thứ tự theo key.
- Chỉ test với H2 và `@EmbeddedKafka` rồi tin là chạy được trên Kafka thật.
::::

3 giờ sáng, database không trả lời trong 2 giây. Listener Kafka tính tiền ném exception, Spring thử đủ 10 lần trong 50 ms, ghi một dòng `ERROR` rồi đọc message tiếp. 1.200 đơn bị bỏ qua, không có cảnh báo nào. Service bên cạnh dùng RabbitMQ thì ngược lại: một message sai dữ liệu được giao lại 4.000 lần mỗi giây, CPU đầy, message khác đứng chờ.

## Xử lý lỗi mặc định của Spring Kafka và Spring AMQP

**Mặc định, Spring Kafka thử 10 lần liền tay rồi bỏ message, Spring AMQP giao lại ngay và mãi. Phải tự khai cách xử lý lỗi.**

| | Spring Kafka | Spring AMQP |
| --- | --- | --- |
| Khi listener ném exception | `DefaultErrorHandler` thử 10 lần không nghỉ | Trả về queue, RabbitMQ giao lại ngay |
| Sau đó | Ghi log, đi tiếp, vì đứng ở một record là cả partition đứng | Classic queue lặp mãi. Quorum queue từ RabbitMQ 4.0 dừng sau 20 lần, không có dead letter exchange (DLX) thì message bị xoá |

```mermaid
flowchart LR
  M["Message"] --> L["@KafkaListener / @RabbitListener"]
  L -->|"thành công"| C["Commit offset / ack"]
  L -->|"lỗi tạm thời"| B["Retry có backoff"]
  B -->|"hết lượt"| D["DLT / DLX"]
  L -->|"lỗi vĩnh viễn"| D
```

Lỗi tạm thời như timeout thì chờ rồi thử lại. Lỗi vĩnh viễn như dữ liệu sai thì chuyển thẳng sang nơi có người xem.

```java
@Bean DefaultErrorHandler kafkaErrors(KafkaTemplate<Object, Object> template) {
    var dlt = new DeadLetterPublishingRecoverer(template);     // → orders-dlt, cùng partition
    var backOff = new ExponentialBackOffWithMaxRetries(3);     // 1 s, 2 s, 4 s
    backOff.setInitialInterval(1_000);
    backOff.setMultiplier(2.0);
    var handler = new DefaultErrorHandler(dlt, backOff);
    handler.addNotRetryableExceptions(ValidationException.class);   // thẳng DLT
    return handler;
}

@KafkaListener(topics = "orders", groupId = "billing", concurrency = "6")   // = 6 partition
void onOrder(OrderPaid e) { billing.chargeOnce(e); }          // idempotent theo e.id()

// Rabbit: spring.rabbitmq.listener.simple.default-requeue-rejected=false
//         + queue orders có x-dead-letter-exchange
```

- Spring Boot tự gắn bean này vào listener. Tạo topic `orders-dlt` có ít nhất bằng số partition của topic gốc. Trước Spring Kafka 3.3 hậu tố là `.DLT`.
- Trong lúc chờ, partition đứng yên, nên đừng kéo lên hàng phút. Cần chờ lâu thì dùng `@RetryableTopic`, đổi lại các event cùng key mất thứ tự.
- Bên Rabbit, `default-requeue-rejected=false` đưa message lỗi sang DLX. Muốn giãn các lần thử thì xem [bài về ack và DLX](https://steelreed.com/posts/rabbitmq-ack-prefetch-dlx-retry/).
- Spring Boot 4.2 cần `spring-boot-starter-rabbitmq` để có `RabbitTemplate`, `spring-boot-starter-amqp` không còn kèm nó.

## Chọn concurrency của listener theo số partition

**Với Kafka, tổng số consumer nhiều hơn số partition thì phần dư ngồi không.**

| | Kafka | RabbitMQ |
| --- | --- | --- |
| Thêm consumer | Tối đa bằng số partition, tính cả các pod: 3 pod với concurrency 6 là 18 consumer | Thêm sức làm thật |
| Thứ tự | Giữ được trong mỗi partition | Mất, cần thì dùng `x-single-active-consumer` |

Muốn Kafka nhanh hơn nữa thì tăng partition, hoặc xử lý mỗi message nhanh hơn.

## @Transactional trên listener không cho exactly-once

**`@Transactional` chỉ lo phần database. Pod chết trước khi commit offset thì message được giao lại và xử lý thêm lần nữa.**

| Transaction | Gộp được | Nằm ngoài |
| --- | --- | --- |
| `@Transactional` | Các lệnh ghi database | Commit offset |
| Kafka, bật bằng `transaction-id-prefix` | Đọc, ghi sang topic khác, commit offset | Database |

Vì vậy `chargeOnce` phải tự nhận ra đơn đã tính tiền, bằng [bảng ghi id đã xử lý](https://steelreed.com/posts/idempotency-kafka-va-ipn-thanh-toan/) trong cùng transaction. Cần gửi event đi tiếp thì ghi vào outbox.

## Test listener Kafka và RabbitMQ với Testcontainers

**Mock `KafkaTemplate` thì test xanh mà cấu hình lỗi vẫn sai, vì phần xử lý lỗi nằm ở container của listener và ở broker.**

```java
@SpringBootTest @Testcontainers
class OrderListenerIT {
  @Container @ServiceConnection static KafkaContainer kafka = new KafkaContainer("apache/kafka:4.1.0");
  @Container @ServiceConnection static RabbitMQContainer rabbit = new RabbitMQContainer("rabbitmq:4-management");
  @Autowired KafkaTemplate<String, String> template;

  @Test void poisonGoesToDlt() {
    template.send("orders", "o-1", "{\"currency\":\"VND2\"}");
    await().atMost(Duration.ofSeconds(10)).until(() -> dltRecords("orders-dlt").size() == 1);
  }
}
```

`@ServiceConnection` tự đưa địa chỉ container vào cấu hình Spring. Để container `static` cho các test dùng chung, vì khởi động lại mất 5 tới 10 giây. Đổi tag image cho khớp production.

Nên test:

1. Message bình thường được xử lý đúng một lần.
2. Cùng message gửi hai lần chỉ ghi một dòng.
3. Message hỏng sang DLT.
4. Lỗi tạm thời thử lại rồi thành công.

## Bài tập

### Bài 1: Sửa listener Kafka có @Transactional và concurrency 12

AI giới thiệu listener của nó là "exactly-once, scale tốt". Code có `@Transactional` và `@KafkaListener(topics = "payments", concurrency = "12")` trên một topic 6 partition. Bên trong gọi `repo.save(payment)` rồi `kafkaTemplate.send("ledger", ...)`. Không khai error handler nào. Tìm các lỗi, với mỗi lỗi nghĩ ra một test, rồi sửa.

::::deep[Lời giải Bài 1]
"Scale tốt" sai ở con số 12. Topic có 6 partition nên sáu thread không được giao gì. In danh sách partition của từng consumer ra là thấy.

"Exactly-once" cũng sai. Database commit rồi pod chết trước khi commit offset thì payment được ghi hai lần. Test: gửi cùng một message hai lần và đếm số dòng. Còn `send` không nằm trong transaction của database, nên rollback xong event `ledger` vẫn có thể đã đi.

Lỗi thứ ba không có trong lời giới thiệu: dùng error handler mặc định, database chết 2 giây là message bị bỏ qua. Test: cho repository ném lỗi vài giây rồi kiểm message vẫn được xử lý hoặc nằm trong `payments-dlt`.

Sửa: `concurrency = "6"`, lưu `payment.id` vào bảng `processed_message` trong cùng transaction, event `ledger` đi qua outbox, và khai `DefaultErrorHandler` như trong bài.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| error handler | /ˈer.ɚ ˈhænd.lɚ/ | bộ xử lý lỗi | "The default error handler skips the record after ten attempts." |
| dead-letter topic | /ded ˈlet̬.ɚ ˈtɑː.pɪk/ | topic chứa message lỗi | "Failed records go to the dead-letter topic on the same partition." |
| non-blocking retry | /nɑːn ˈblɑː.kɪŋ ˈriː.traɪ/ | retry không chặn partition | "Non-blocking retries keep the partition moving but break ordering." |
| concurrency | /kənˈkɝː.ən.si/ | số luồng xử lý song song | "Listener concurrency above the partition count just leaves threads idle." |
| single active consumer | /ˈsɪŋ.ɡəl ˈæk.tɪv kənˈsuː.mɚ/ | chỉ một consumer chạy | "We enabled single active consumer to keep ordering on that queue." |
| service connection | /ˈsɝː.vɪs kəˈnek.ʃən/ | Spring Boot tự nối container | "With service connections the test reads the broker address from the container." |
