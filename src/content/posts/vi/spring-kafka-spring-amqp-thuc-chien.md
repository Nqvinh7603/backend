---
title: "Spring Kafka và Spring AMQP thực chiến: listener, xử lý lỗi, transaction, concurrency và test"
description: "Những mặc định nguy hiểm của @KafkaListener và @RabbitListener: DefaultErrorHandler bỏ qua message sau 10 lần, Spring AMQP requeue mãi, DLT và DLX, transaction không bao DB, concurrency so với số partition, và test bằng Testcontainers."
date: 2026-12-05
area: messaging
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [spring-kafka, spring-amqp, kafka-listener, rabbit-listener, error-handling, testcontainers]
---

:::summary
```mermaid
flowchart LR
  M["Message"] --> L["@KafkaListener / @RabbitListener"]
  L -->|"thành công"| C["Commit offset / ack"]
  L -->|"lỗi tạm thời"| B["Retry có backoff"]
  B -->|"hết lượt"| D["DLT / DLX"]
  L -->|"lỗi vĩnh viễn"| D
```

- **Spring Kafka** mặc định thử 10 lần không chờ, rồi **ghi log và bỏ qua** message: mất im lặng.
- **Spring AMQP** mặc định **requeue mãi** khi listener ném exception thường: poison message.
- Cấu hình rõ: backoff, danh sách lỗi không retry, **DLT** (Kafka) hoặc **DLX** (RabbitMQ).
- Transaction Kafka **không bao gồm** DB; consumer vẫn phải idempotent.
- `concurrency` lớn hơn số partition là thread ngồi chơi; nhiều consumer trên một queue Rabbit là mất thứ tự.

**Đọc tiếp nếu:** bạn sắp duyệt một listener AI viết kèm câu "đã exactly-once", hoặc vừa thấy message biến mất không dấu vết.
:::

::::sheet
### Ghi nhớ
- Kafka: `DefaultErrorHandler` + `DeadLetterPublishingRecoverer` + `ExponentialBackOff`.
- Rabbit: `default-requeue-rejected: false` + DLX.
- DLT cần số partition ít nhất bằng topic gốc.
- Test bất đồng bộ bằng Awaitility, không `Thread.sleep`.
### Điểm phỏng vấn
- Listener ném exception thì sao? → Kafka: 10 lần rồi bỏ qua; Rabbit: requeue mãi. Phải cấu hình.
- `@Transactional` trên listener có exactly-once không? → Không với DB; chỉ consume-process-produce trong Kafka.
- `concurrency=12`, 6 partition? → 6 thread rảnh; scale bằng partition.
### Lỗi thường gặp
- Retry blocking dài (phút) trong listener Kafka: partition đứng, dễ rebalance.
- `@RetryableTopic` cho luồng cần thứ tự: retry topic phá thứ tự theo key.
- Test dùng H2 và `@EmbeddedKafka` rồi tin là chạy được trên Kafka thật.
::::

## 1. Vấn đề

Listener Kafka gặp lỗi DB 2 giây lúc 3 giờ sáng. 10 lần thử xong trong 50 ms, message bị bỏ qua, offset đi tiếp: 1.200 đơn không được tính tiền, chỉ còn một dòng log `ERROR`. Bên RabbitMQ, một message sai làm consumer requeue 4.000 lần/giây.

## 2. Ý chính

Annotation giống nhau, nhưng mặc định khi lỗi thì ngược nhau. Phải cấu hình cả hai.

| | Spring Kafka | Spring AMQP |
| --- | --- | --- |
| Lỗi mặc định | `DefaultErrorHandler`: 10 lần liền, rồi log và **bỏ qua** | requeue **mãi** (trừ lỗi chuyển đổi message) |
| Nên dùng | backoff + `DeadLetterPublishingRecoverer` → topic `orders.DLT` | `default-requeue-rejected: false` + DLX + queue chờ có TTL |
| Retry không chặn | `@RetryableTopic` (topic `-retry`, `-dlt`) | TTL + DLX |
| Ack mặc định | commit offset sau mỗi batch `poll` (`AckMode.BATCH`) | ack khi listener trả về (`AUTO`) |
| `concurrency` | số consumer thread, tối đa có ích = số partition | `"3-10"`: tự tăng giảm consumer trên một queue |
| Thứ tự | giữ trong partition, mỗi partition một thread | mất khi > 1 consumer; cần `x-single-active-consumer` |

### 2.1 Transaction bao được những gì?

`transaction-id-prefix` bật **Kafka transaction**: đọc, xử lý, ghi topic khác và commit offset là một khối (**exactly-once trong Kafka**). DB thì nằm ngoài: DB commit rồi crash trước khi commit offset là message được giao lại. Cách sống chung: consumer **idempotent** (bảng `processed_message`), event ra ngoài đi qua **outbox**. Rabbit: `channelTransacted` chậm vài lần; dùng **publisher confirm** thay.

Đọc kỹ cách khử trùng ở [Idempotency phần 2](/posts/idempotency-kafka-va-ipn-thanh-toan).

## 3. Trong Java

Cấu hình lỗi cho Spring Kafka; Spring Boot tự gắn bean này vào container factory.

```java
@Bean DefaultErrorHandler kafkaErrors(KafkaTemplate<Object, Object> template) {
    var dlt = new DeadLetterPublishingRecoverer(template);     // → orders.DLT, cùng partition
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

Ngôn ngữ khác: Go/Node.js không có container sẵn; tự viết vòng lặp retry, DLQ như trên.

::::deep[Test bằng Testcontainers]
Test trên broker thật, không mock template. Bốn ca tối thiểu: đúng một lần, giao trùng chỉ ghi một dòng, poison vào DLT/DLX, lỗi tạm thời thử lại rồi thành công.

```java
@SpringBootTest @Testcontainers
class OrderListenerIT {
  @Container @ServiceConnection static KafkaContainer kafka = new KafkaContainer("apache/kafka:4.1.0");
  @Container @ServiceConnection static RabbitMQContainer rabbit = new RabbitMQContainer("rabbitmq:4-management");
  @Autowired KafkaTemplate<String, String> template;

  @Test void poisonGoesToDlt() {
    template.send("orders", "o-1", "{\"currency\":\"VND2\"}");
    await().atMost(Duration.ofSeconds(10)).until(() -> dltRecords("orders.DLT").size() == 1);
  }
}
```

- `@ServiceConnection` (Spring Boot 3.1+) tự đặt bootstrap servers, host Rabbit; không cần `@DynamicPropertySource`.
- `@EmbeddedKafka` nhanh nhưng không phải bản broker bạn chạy production; giữ cho test đơn vị của cấu hình.
- Dùng chung container cho cả suite (static), nếu không mỗi class tốn 5–10 giây khởi động.
::::

## 4. Làm việc với AI

**Giao cho AI:** sinh cấu hình error handler, DLT/DLX, và bốn test Testcontainers ở trên.

**Tự kiểm trong code AI viết:**

- [ ] Có `DefaultErrorHandler` với backoff và recoverer; không để mặc định.
- [ ] Rabbit có `default-requeue-rejected: false` và DLX.
- [ ] Lỗi validation nằm trong danh sách không retry.
- [ ] `concurrency` ≤ số partition; luồng Rabbit cần thứ tự có single active consumer.
- [ ] Không có câu "exactly-once" khi listener ghi DB mà thiếu khử trùng.

## 5. Bài tập

### Bài 1: Duyệt listener AI viết

AI viết: "Listener exactly-once, scale tốt." Code: `@Transactional` + `@KafkaListener(topics = "payments", concurrency = "12")` trên topic 6 partition; trong hàm: `repo.save(payment)` rồi `kafkaTemplate.send("ledger", ...)`; không khai báo error handler. Tìm các lỗi, nêu test chứng minh, sửa.

::::deep[Lời giải Bài 1]
- **12 thread, 6 partition:** 6 thread không được giao partition. Scale bằng tăng partition, không bằng thread.
- **Không exactly-once:** `@Transactional` là transaction DB; `send` không nằm trong đó (hoặc nằm trong Kafka transaction riêng). DB commit, crash trước commit offset → xử lý lại, ghi `payment` hai lần. Test: giết consumer sau `save`, gửi lại, đếm dòng.
- **Error handler mặc định:** lỗi DB ngắn → 10 lần trong vài ms rồi bỏ qua. Test: chặn DB 2 giây, kiểm message vào DLT chứ không mất.
- **Sửa:** `concurrency=6`; bảng `processed_message` với khoá `payment.id` cùng transaction DB; event `ledger` ghi vào outbox; `DefaultErrorHandler` có backoff và DLT.
::::

## Tóm tắt

- Spring Kafka mặc định bỏ qua message sau 10 lần; Spring AMQP requeue mãi.
- Luôn cấu hình backoff, lỗi không retry, DLT hoặc DLX.
- Transaction Kafka không bao gồm DB: consumer idempotent và outbox.
- Scale Kafka bằng partition; Rabbit nhiều consumer là mất thứ tự.
- Test bằng Testcontainers trên broker thật, chờ bằng Awaitility.

Đọc thêm: [RabbitMQ: ack, prefetch, DLX và retry](/posts/rabbitmq-ack-prefetch-dlx-retry).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| error handler | /ˈer.ɚ ˈhænd.lɚ/ | bộ xử lý lỗi | "The default error handler skips the record after ten attempts." |
| dead-letter topic | /ded ˈlet̬.ɚ ˈtɑː.pɪk/ | topic chứa message lỗi | "Failed records go to the dead-letter topic on the same partition." |
| non-blocking retry | /nɑːn ˈblɑː.kɪŋ ˈriː.traɪ/ | retry không chặn partition | "Non-blocking retries keep the partition moving but break ordering." |
| concurrency | /kənˈkɝː.ən.si/ | số luồng xử lý song song | "Listener concurrency above the partition count just leaves threads idle." |
| single active consumer | /ˈsɪŋ.ɡəl ˈæk.tɪv kənˈsuː.mɚ/ | chỉ một consumer chạy | "We enabled single active consumer to keep ordering on that queue." |
| service connection | /ˈsɝː.vɪs kəˈnek.ʃən/ | Spring Boot tự nối container | "With service connections the test reads the broker address from the container." |
