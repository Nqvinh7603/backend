---
title: "Case study: gọi fraud-check đồng bộ qua Kafka và Redis — nên hay không?"
description: "Review một service ví điện tử chờ kết quả chống gian lận qua Kafka và dùng Redis làm nơi ghép cặp request-reply: message envelope, event khác command, tám lỗi thiết kế, các phương án thay thế (ReplyingKafkaTemplate, reply partition, HTTP có timeout, UX bất đồng bộ) và transactional outbox."
date: 2026-11-18
area: system-design
level: senior
kind: practice
series: backend-advanced
tags: [request-reply, correlation-id, replying-kafka-template, transactional-outbox, fail-closed]
---

> Cụm bài **Kafka và message broker**: [1. Message broker: 4 bài toán của request-response và cách chọn broker](/posts/message-broker-va-cach-chon) · [2. Vì sao Kafka nhanh và bền: log, zero-copy, batching, replication](/posts/kafka-vi-sao-nhanh-va-ben) · [3. Cấu hình Kafka theo mục tiêu: throughput, latency, durability, availability](/posts/cau-hinh-kafka-theo-muc-tieu) · **4. Case study: gọi fraud-check đồng bộ qua Kafka và Redis — nên hay không?** · [5. Ôn CCDAK: 40 câu hỏi Kafka đáng nhớ](/posts/on-thi-ccdak)

Message broker sinh ra để hai bên **không phải chờ nhau**. Nhưng sớm hay muộn sẽ có người hỏi: "Service chống gian lận chỉ nghe Kafka, mà mình cần kết quả trước khi trả lời người dùng. Gửi qua Kafka rồi chờ được không?". Được, nhưng cái giá thường bị đánh giá thấp.

Bài này review một service ví điện tử (Spring Boot 3.2) làm đúng điều đó: gửi lệnh kiểm tra gian lận vào Kafka rồi **poll Redis** chờ kết quả. Gồm: ràng buộc, envelope, event và command, tám vấn đề (có số đo), các phương án thay thế (một bản mình chạy trên cluster 3 broker), outbox, và kết luận.

Nên đọc trước: [Vì sao Kafka nhanh và bền](/posts/kafka-vi-sao-nhanh-va-ben) (partition, key, consumer group), [Cấu hình Kafka theo mục tiêu](/posts/cau-hinh-kafka-theo-muc-tieu) (auto-commit) và [Idempotency phần 2](/posts/idempotency-kafka-va-ipn-thanh-toan) (consumer idempotent, outbox).

## 1. Bài toán và ràng buộc

Người dùng bấm "Thanh toán" trong ví. Trước khi trừ tiền, ví phải hỏi service **fraud-detection** xem giao dịch có đáng ngờ không. Các ràng buộc thực tế:

- **Fraud-detection chỉ nhận đầu vào qua Kafka**, không có HTTP API.
- **Người dùng đang chờ**: phản hồi dưới 1–2 giây, fraud-check chỉ được vài trăm mili giây.
- **Ví chạy nhiều instance**: instance gửi lệnh chưa chắc là instance nhận kết quả.
- **Tiền thật**: phải quyết định rõ khi fraud-check chậm hoặc chết, cho qua (fail-open) hay chặn (fail-closed).

Code gốc có hai endpoint: `POST /api/v1/payments` giả lập giao dịch rồi bắn **event** `FUND_TRANSFER` (gửi xong là quên); `POST /api/v1/payments/sync` bắn **command** kiểm tra gian lận rồi đứng chờ kết quả. Bài này chủ yếu nói về endpoint thứ hai.

## 2. Message envelope và đặt tên topic

Mọi message đi qua một thư viện nội bộ, bọc payload trong một **envelope** gồm ba phần:

- `meta`: `message_id` (UUID), `original_message_id` (id của message mà message này trả lời, null nếu không trả lời ai), `type` (`EVENT`, `COMMAND`…), `service_id` (service gửi), `timestamp`, `auto_retry`.
- `message_code`: loại nghiệp vụ, ví dụ `FUND_TRANSFER`.
- `payload`: dữ liệu giao dịch (id, loại PAYMENT/TOPUP, tài khoản nợ, tài khoản có, số tiền, trạng thái, thời điểm tạo).

Quy ước tên topic: `<tenant>-<service sở hữu>-<tên>-<môi trường>`, ví dụ `ronin-wallet-transactions-dev` và `ronin-fraud-detection-result-dev`.

Envelope có ý tốt: id duy nhất để khử trùng, id tương quan để ghép reply với request, loại message để consumer biết xử lý thế nào. Một senior sẽ bổ sung:

- **`schema_version`** hoặc schema registry, để consumer biết mình đang đọc phiên bản payload nào.
- **`reply_to` và `deadline`**: trả lời vào đâu, và sau thời điểm nào thì khỏi trả lời. Không có deadline, fraud-detection vẫn chấm điểm những lệnh mà bên gọi đã bỏ cuộc từ lâu.
- **Môi trường trong tên topic** chỉ hợp lý khi nhiều môi trường dùng chung cluster; tách cluster theo môi trường an toàn hơn.
- Chuẩn có sẵn: **CloudEvents** (`id`, `source`, `type`, `time` và cách ánh xạ vào Kafka header).

:::tradeoff[Metadata trong envelope JSON hay trong Kafka header]{level=mid}
- **Trong envelope (body)**: tự mô tả, đi theo message qua mọi hệ thống (lưu file, đẩy sang S3, log), dễ đọc khi debug. Nhưng muốn định tuyến hay lọc thì phải deserialize toàn bộ body, và mọi producer/consumer phải dùng chung thư viện envelope.
- **Trong Kafka header**: đọc được mà không cần parse payload, framework hiểu sẵn (Spring đặt `kafka_correlationId`, `kafka_replyTopic` vào header), payload giữ đúng schema nghiệp vụ. Nhưng header dễ bị rơi khi dữ liệu rời Kafka (connector, export) nếu không cấu hình giữ lại.
- Thực tế hay dùng cả hai: id tương quan, reply topic, trace context (`traceparent`) ở header; dữ liệu nghiệp vụ và id nghiệp vụ trong body.
:::

## 3. Event và command là hai thứ khác nhau

- **Event**: "chuyện đã xảy ra", ví dụ `FundTransferred`. Bất biến, viết ở thì quá khứ, bên gửi **không biết và không quan tâm** ai nghe. Không ai trả lời event.
- **Command**: "hãy làm việc này", ví dụ `CheckFraud`. Có một bên nhận chịu trách nhiệm, có thể bị từ chối, thường cần kết quả.

Code gốc gửi cả event `FUND_TRANSFER` và command kiểm tra gian lận vào **cùng một topic** `ronin-wallet-transactions-dev`, phân biệt bằng `meta.type`.

:::pitfall[Gửi command và event vào chung một topic]{level=mid}
Khi một topic chứa cả event `FUND_TRANSFER` và command "kiểm tra gian lận", mọi consumer phải parse envelope rồi rẽ nhánh theo `type`; consumer chỉ cần event vẫn phải nhận và bỏ command; retention, số partition và ACL không chỉnh riêng được, trong khi command vô nghĩa sau vài giây còn event có thể cần giữ hàng tuần. Tách topic: `wallet.fund-transferred` (event, nhiều consumer) và `fraud-check.commands` (command, một chủ sở hữu), `fraud-check.replies` cho kết quả.
:::

## 4. Thiết kế gốc: request-reply với Redis làm nơi ghép cặp

```mermaid
sequenceDiagram
    participant U as Người dùng
    participant W1 as Wallet instance 1
    participant K as Kafka
    participant FD as Fraud-detection
    participant W2 as Wallet instance 2
    participant R as Redis
    U->>W1: POST /payments/sync
    W1->>K: COMMAND (message_id = m1)
    W1->>W1: sleep 5 ms, rồi poll Redis với backoff
    K->>FD: COMMAND m1
    FD->>K: RESULT (original_message_id = m1)
    K->>W2: RESULT m1 (consumer group ronin-wallet)
    W2->>R: SET wallet:m1 = result, TTL
    W1->>R: GET wallet:m1 (thấy kết quả)
    W1-->>U: 200 + kết quả
    W1-)R: DEL wallet:m1 (bất đồng bộ)
```

Reply được giao cho **một** instance bất kỳ trong group `ronin-wallet`, không chắc là instance đang giữ HTTP request. Redis làm **kho tương quan dùng chung**: ai nhận reply thì ghi khoá `<service_id>:<original_message_id>`, instance đang chờ thì đọc. Ý tưởng hợp lý; vấn đề nằm ở cách làm.

Vòng chờ, rút gọn từ `KafkaConnector.sendSync`:

```java
Thread.sleep(5);    // wait for consumer receiving and processing (tuning)
int leftTime = cacheTimeout;
...
while (leftTime >= 0) {
    var response = getResponseFromCache(...);
    if (response != null) return response;
    var delay = (int) (initDelay * Math.pow(BACKOFF_MULTIPLIER, attempt++));
    leftTime -= delay;
    Thread.sleep(delay);
}
return null;
```

với `cacheTimeout` lấy từ `spring.redis.timeout: 300000`, `initDelay = 20`, hệ số 2.

## 5. Review: tám vấn đề

### 5.1. Chờ 5 phút trên thread của servlet, và backoff không có trần

Ngân sách chờ là 300 000 ms, chính comment trong code cũng thừa nhận "biz timeout should be different from cache infra timeout". Mình chạy lại đúng lịch poll đó (Java 21, chỉ mô phỏng thời gian):

```text
poll at ms: 5 25 65 145 305 625 1265 2545 5105 10225 20465 40945 81905 163825
returns null at ms: 327665 (polls=14)
reply ready at 700 ms   -> seen at 1265 ms
reply ready at 1300 ms  -> seen at 2545 ms
reply ready at 2600 ms  -> seen at 5105 ms
reply ready at 170000 ms -> seen at never (timeout 327665 ms)
```

Ba hậu quả:

1. **Thread exhaustion**: Tomcat mặc định có 200 thread. Nếu fraud-detection chậm, mỗi request giữ một thread tới **5,5 phút**. Chỉ cần khoảng 1 request/giây là sau hơn 3 phút toàn bộ thread bị chiếm, kể cả các endpoint không liên quan cũng chết.
2. **Độ trễ bị nhân đôi**: backoff không có trần nên khoảng cách giữa hai lần poll lớn dần. Reply có sau 2,6 giây thì tới 5,1 giây mới được thấy.
3. **Khoảng mù cuối**: lần poll cuối ở giây 163,8; sau đó thread ngủ thêm 163,8 giây rồi trả `null` **mà không poll lần nữa**. Reply tới trong khoảng đó bị bỏ qua dù vẫn nằm trong Redis.

Thêm một chi tiết: dự án dùng Spring Boot 3.2, nơi `spring.redis.*` đã đổi thành `spring.data.redis.*`, nên `spring.redis.timeout` không còn cấu hình client Redis; nó chỉ được `@Value` đọc làm ngân sách chờ.

:::pitfall[Backoff không có trần biến một reply 2,6 giây thành 5,1 giây]{level=senior}
Poll Redis với delay 20 ms × 2^n trong ngân sách 300 000 ms: reply sẵn sàng ở 2 600 ms được thấy ở 5 105 ms, lần poll cuối ở 163 825 ms rồi thread ngủ tiếp và trả `null` ở 327 665 ms mà không poll lại, mỗi request treo thread servlet hơn 5 phút. Sửa: timeout nghiệp vụ riêng (vài trăm ms tới 2 s), backoff có trần, hoặc tốt hơn là không poll (`CompletableFuture`, `BLPOP` có timeout, `ReplyingKafkaTemplate`), và kiểm tra lần cuối trước khi báo timeout.
:::

### 5.2. Fail-open ngầm khi không có kết quả

```java
KafkaMessage<FraudCheckResult> response = kafkaConnector.sendSync(transactionTopic, message);
return response.getPayload();
} catch (Exception e) {
    log.error("Failed to produce the message to topic: " + transactionTopic);
    return null;    // TODO: return the default value
```

Người gọi không phân biệt được "không gian lận", "gian lận" và "không biết".

:::pitfall[Timeout của fraud-check biến thành HTTP 200 rỗng]{level=senior}
Khi hết giờ, `sendSync` trả `null`, `response.getPayload()` ném NPE, `catch (Exception e)` nuốt nó, log "Failed to produce" (sai nguyên nhân, vì gửi đã thành công) và trả `null`; controller trả 200 với body rỗng. Đây là fail-open ngầm: giao dịch đáng ngờ đi qua đúng lúc chống gian lận gặp sự cố. Sửa: kết quả có ba trạng thái (`APPROVED`, `REJECTED`, `UNKNOWN`), timeout là kết quả tường minh, chính sách cho `UNKNOWN` do nghiệp vụ quyết định.
:::

:::tradeoff[Fail-open hay fail-closed khi fraud-check không trả lời]{level=senior}
- **Fail-open** (cho qua): trải nghiệm người dùng không bị ảnh hưởng khi fraud-detection chết, nhưng kẻ gian chỉ cần chờ (hoặc gây ra) sự cố là qua mặt được. Hợp với giao dịch nhỏ, rủi ro thấp.
- **Fail-closed** (chặn): an toàn về tiền, nhưng sự cố của một service phụ trợ thành sự cố toàn bộ luồng thanh toán, doanh thu dừng.
- **Giữa hai cực**: cho qua dưới một hạn mức (ví dụ 500 000 đ) hoặc với người dùng có lịch sử tốt, còn lại đưa vào `PENDING_REVIEW` và kiểm tra bù bất đồng bộ khi fraud-detection sống lại. Quyết định này là của nghiệp vụ và phải được viết ra (ADR), không phải một `return null` trong `catch`.
:::

### 5.3. Command và event chung topic

Đã nói ở mục 3. Thêm một hệ quả: fraud-detection phải đọc cả dòng event giao dịch (lưu lượng lớn) chỉ để lọc ra vài command cần trả lời, và lag của event kéo theo độ trễ của command đang có người chờ.

### 5.4. Không có message key

```java
kafkaTemplate.send(topic, request);
```

Không có key thì producer dùng sticky partitioner (dồn record vào một partition tới khi batch đầy), nên hai giao dịch của cùng tài khoản có thể ở hai partition và được xử lý lệch thứ tự, trong khi chống gian lận cần thứ tự theo tài khoản. Dùng `debit_account` làm key; để ý hot key của tài khoản merchant lớn.

### 5.5. `send()` bất đồng bộ, nên `try/catch` không bắt được lỗi broker

Với endpoint "fire-and-forget", event có thể mất mà log vẫn ghi "Produced a message". Với endpoint đồng bộ, request gửi thất bại vẫn đứng chờ đủ 5 phút.

:::pitfall[`try/catch` quanh `kafkaTemplate.send()` không thấy lỗi gửi]{level=mid}
`KafkaTemplate.send` (Spring Kafka 3.x) trả `CompletableFuture<SendResult<K, V>>` và không ném lỗi broker một cách đồng bộ; `KafkaProducer.send` cũng chỉ ném ngay các lỗi như serialize hoặc chờ metadata quá `max.block.ms`. Lỗi sau đó (hết `delivery.timeout.ms`, `NotEnoughReplicasException`, thiếu quyền) chỉ nằm trong future. Xử lý bằng `whenComplete((result, ex) -> …)`, hoặc `.get(timeout)` khi thực sự cần chờ, và với request-reply thì hoàn thành future đang chờ bằng exception để bên gọi không đứng chờ một reply không bao giờ đến.
:::

### 5.6. Dual write: event cho một giao dịch không có transaction

Endpoint thường tạo giao dịch "giả" rồi gửi event, không có DB transaction nào. Khi gắn với DB thật, đây là **dual write**: ghi DB thành công rồi gửi Kafka thất bại (mất event, kế toán không bao giờ biết), hoặc gửi Kafka xong rồi transaction DB rollback (event về một giao dịch không tồn tại). Lời giải chuẩn là transactional outbox, ở mục 7.

### 5.7. Kryo không bắt buộc đăng ký class, và chi phí poll Redis

```java
kryo.setRegistrationRequired(false);
```

Giá trị Redis được ghi bằng `writeClassAndObject`, tên class nằm trong dữ liệu, và khi đọc Kryo khởi tạo **bất kỳ class nào** trên classpath. Ai ghi được vào Redis có thể ép service khởi tạo class tuỳ ý (cùng họ lỗ hổng với Java deserialization). Định dạng còn gắn chặt với cấu trúc class, nên rolling deploy đổi field là instance cũ/mới không đọc được của nhau. Dùng JSON với kiểu cố định, hoặc bắt buộc đăng ký class.

Về tải: mỗi request đang chờ tạo tới 14 lệnh `GET` chỉ để hỏi "có chưa". Lựa chọn không poll: `BLPOP` có timeout, Pub/Sub theo kênh của instance, hoặc keyspace notifications.

### 5.8. Auto-commit và lần ghi Redis không retry

```java
// TODO: add retry logic
public void pushResponseToCache(KafkaMessage message) {
```

Consumer reply bật `enable-auto-commit: true`: offset được commit theo chu kỳ, không gắn với việc ghi Redis xong. Ghi Redis lỗi thì error handler mặc định retry vài lần rồi bỏ record; process chết sau commit nhưng trước khi ghi Redis thì reply mất. Mất reply chỉ đáng lo vì ở đây timeout biến thành fail-open (5.2): một reply mất là một giao dịch không được kiểm tra.

Một chi tiết hợp đồng: khoá ghi dùng `service_id` **trong reply**, khoá đọc dùng `service_id` **trong request**. Nếu fraud-detection đặt `service_id` là tên của chính nó (điều tự nhiên với trường "service gửi"), hai khoá không bao giờ khớp và mọi request đều timeout. Hợp đồng phải nói rõ: reply mang `reply_to`/`correlation_id` do bên gọi cấp, bên trả lời chỉ chép lại.
## 6. Các phương án thay thế

| Phương án | Ý tưởng | Ưu | Nhược |
| --- | --- | --- | --- |
| A. `ReplyingKafkaTemplate` | Spring gắn `correlationId` + `replyTopic` vào header, giữ map future đang chờ, hoàn thành khi reply về | Không poll, timeout chuẩn, ít code | Mỗi instance phải nhận được reply của mình (group riêng hoặc partition riêng) |
| B. Reply partition/topic theo instance + map future | Như A, tự viết bằng kafka-clients | Hiểu rõ cơ chế, không phụ thuộc Spring | Phải quản lý ánh xạ instance → partition |
| C. Redis `BLPOP` thay cho poll | Giữ kiến trúc gốc, chờ chặn có timeout | Thay đổi nhỏ | Vẫn chặn thread, vẫn thêm Redis vào đường găng |
| D. HTTP/gRPC đồng bộ có timeout | Fraud-detection mở API chấm điểm | Đơn giản nhất cho câu hỏi cần trả lời ngay, có circuit breaker, retry, tracing sẵn | Phải sửa fraud-detection, coupling thời gian |
| E. UX bất đồng bộ | Trả `202` + trạng thái `PENDING`, đẩy kết quả qua push/webhook/polling | Không chặn thread, chịu được fraud chậm | Đổi luồng sản phẩm, máy trạng thái phức tạp hơn |

### 6.1. Phương án B: mình tự viết và chạy

Ý tưởng: mỗi instance ví sở hữu một partition của topic reply (cố định, ví dụ theo ordinal của StatefulSet), đọc nó bằng `assign()` (không cần consumer group), giữ một `ConcurrentHashMap<correlationId, CompletableFuture>`. Command mang header `correlation-id` và `reply-partition`; fraud-detection chép lại `correlation-id` và gửi reply vào đúng partition đó. Phần lõi:

```java
CompletableFuture<String> check(String txId, String debitAccount, long amount, Duration timeout) {
    String correlationId = UUID.randomUUID().toString();
    var future = new CompletableFuture<String>();
    pending.put(correlationId, future);
    var record = new ProducerRecord<>(COMMANDS, debitAccount, txId + ":" + amount); // key = tài khoản
    record.headers().add("correlation-id", correlationId.getBytes(UTF_8));
    record.headers().add("reply-partition", String.valueOf(replyPartition).getBytes(UTF_8));
    producer.send(record, (md, ex) -> { if (ex != null) future.completeExceptionally(ex); });
    return future.orTimeout(timeout.toMillis(), TimeUnit.MILLISECONDS)
                 .whenComplete((v, ex) -> pending.remove(correlationId));   // không rò map
}

private void listen() {                       // một thread cho mỗi instance
    try (var c = consumer(null)) {            // không group.id: tự assign partition
        var tp = new TopicPartition(REPLIES, replyPartition);
        c.assign(List.of(tp));
        c.seekToEnd(List.of(tp));
        while (running) {
            for (var r : c.poll(Duration.ofMillis(50))) {
                var f = pending.get(header(r, "correlation-id"));
                if (f != null) f.complete(r.value());   // reply trễ hoặc lạ: bỏ qua
            }
        }
    }
}
```

Bên gọi quyết định rõ ràng khi hết giờ:

```java
String verdict = client.check("tx-1", "acc-1", 100_000, Duration.ofSeconds(2))
    .exceptionally(ex -> {
        Throwable cause = ex instanceof CompletionException ? ex.getCause() : ex;
        return cause instanceof TimeoutException ? "TIMEOUT->HOLD" : "ERROR->HOLD";
    })
    .join();
```

Kết quả chạy trên cluster 3 broker KRaft (cp-kafka 7.5.3, kafka-clients 4.1.1, `acks=all`, laptop):

```text
200 sequential checks: OK=180 REVIEW=20 p50=5 ms p99=23 ms max=26 ms
200 concurrent checks done in 60 ms, pending map size=0/0
slow responder: verdict=TIMEOUT->HOLD after 2004 ms, pending=0
late reply dropped, pending=0
```

Không poll, reply được thấy ngay khi về, timeout 2 giây là quyết định tường minh, reply trễ bị bỏ mà không rò bộ nhớ. Số đo trên máy cục bộ, không phải production.

:::pitfall[`exceptionally` sau `whenComplete` nhận `CompletionException`, không phải `TimeoutException`]{level=mid}
`future.orTimeout(...)` hoàn thành future bằng `TimeoutException`, nhưng stage tạo ra bởi `.whenComplete(...)` truyền lỗi đó xuống dưới dạng `CompletionException` bọc ngoài. Vì vậy `.exceptionally(ex -> ex instanceof TimeoutException ? … : …)` luôn đi nhánh "lỗi khác". Lần chạy đầu của mình trả `ERROR->HOLD` thay vì `TIMEOUT->HOLD` vì đúng lỗi này. Luôn bóc `ex.getCause()` khi `ex` là `CompletionException` trước khi phân loại lỗi.
:::

### 6.2. Phương án A: `ReplyingKafkaTemplate` trong Spring Boot 3

(Đoạn này mình chưa chạy; API theo Spring Kafka 3.x.)

```java
@Bean
ReplyingKafkaTemplate<String, FraudCheckCommand, FraudVerdict> fraudTemplate(
        ProducerFactory<String, FraudCheckCommand> pf,
        ConcurrentKafkaListenerContainerFactory<String, FraudVerdict> factory,
        @Value("${app.instance-id}") String instanceId) {
    var replies = factory.createContainer("fraud-check.replies");
    replies.getContainerProperties().setGroupId("wallet-replies-" + instanceId); // group riêng mỗi instance
    var template = new ReplyingKafkaTemplate<>(pf, replies);
    template.setDefaultReplyTimeout(Duration.ofSeconds(2));
    template.setSharedReplyTopic(true);   // instance nhận cả reply của instance khác và bỏ qua
    return template;
}

public FraudVerdict check(FraudCheckCommand cmd) throws Exception {
    var record = new ProducerRecord<String, FraudCheckCommand>("fraud-check.commands", cmd.debitAccount(), cmd);
    return fraudTemplate.sendAndReceive(record).get(2, TimeUnit.SECONDS).value();
}
```

Phía fraud-detection chỉ cần `@KafkaListener` + `@SendTo` (listener container factory có reply template); Spring tự chép header tương quan. Hai cách để reply về đúng instance:

:::tradeoff[Group riêng mỗi instance hay partition riêng mỗi instance cho topic reply]{level=senior}
- **Group riêng mỗi instance** (`setSharedReplyTopic(true)`): không cần cấu hình gì thêm, autoscale thoải mái. Nhưng mỗi instance đọc **mọi** reply rồi bỏ phần không phải của mình: N instance là N lần lưu lượng đọc, và mỗi lần scale tạo ra một group mới để lại offset rác.
- **Partition riêng mỗi instance** (header `KafkaHeaders.REPLY_PARTITION`, consumer `assign()` cố định): mỗi reply chỉ đọc một lần. Nhưng cần danh tính ổn định (ordinal của StatefulSet), số partition ≥ số instance tối đa, và khi một instance chết, reply của nó chẳng ai đọc (chấp nhận được vì request của nó cũng đã chết theo).
- Topic reply riêng cho mỗi instance cũng được, nhưng tạo/xoá topic theo vòng đời pod là gánh nặng vận hành.
:::

## 7. Transactional outbox: khi giao dịch thật được ghi DB

Thay cho "ghi DB rồi gửi Kafka", ghi **cả hai** vào DB trong một transaction, và để một tiến trình khác chuyển outbox sang Kafka (PostgreSQL):

```sql
CREATE TABLE outbox (
    id           uuid PRIMARY KEY,
    aggregate_id text        NOT NULL,     -- dùng làm message key, ví dụ debit_account
    topic        text        NOT NULL,
    payload      jsonb       NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now(),
    published_at timestamptz
);
CREATE INDEX outbox_unpublished ON outbox (created_at) WHERE published_at IS NULL;

-- trong transaction nghiệp vụ
BEGIN;
INSERT INTO wallet_transaction (...) VALUES (...);
INSERT INTO outbox (id, aggregate_id, topic, payload) VALUES (...);
COMMIT;

-- relay (chạy được nhiều bản song song)
SELECT id, aggregate_id, topic, payload FROM outbox
WHERE published_at IS NULL ORDER BY created_at LIMIT 100
FOR UPDATE SKIP LOCKED;
-- gửi Kafka, chờ ack, rồi:
UPDATE outbox SET published_at = now() WHERE id = ANY(?);
```

Relay có thể gửi xong rồi chết trước khi `UPDATE`, nên outbox cho **at-least-once**: consumer phải khử trùng theo `id` (xem [Idempotency phần 2](/posts/idempotency-kafka-va-ipn-thanh-toan)). Thay cho relay polling có thể dùng CDC (Debezium đọc WAL của PostgreSQL hoặc binlog của MySQL), độ trễ thấp hơn và không quét bảng, đổi lại thêm một hệ thống phải vận hành. Với MySQL 8.0+, `FOR UPDATE SKIP LOCKED` cũng có.

:::tradeoff[Outbox qua polling relay hay CDC (Debezium)]{level=senior}
- **Polling relay**: chỉ cần DB và một job, dễ debug. Độ trễ = chu kỳ poll (100 ms–1 s), tải truy vấn đều đặn, phải dọn bảng outbox.
- **CDC**: độ trễ thấp, không thêm truy vấn, thứ tự theo commit. Nhưng thêm Kafka Connect + Debezium, và replication slot của PostgreSQL bị bỏ quên sẽ giữ WAL làm đầy đĩa.
- Cả hai đều at-least-once, nên consumer idempotent là bắt buộc. Bắt đầu bằng polling; chuyển sang CDC khi độ trễ hoặc tải truy vấn thành vấn đề.
:::

## 8. Kết luận: nên hay không?

Câu trả lời ngắn: **không nên làm mặc định**, nhưng chấp nhận được trong một số điều kiện.

Gọi đồng bộ qua Kafka thêm hai chặng broker, một consumer group mỗi phía và một kho tương quan. Bạn nhận mọi nhược điểm của RPC (fraud chậm thì ví chậm) mà không có ưu điểm của messaging (bên gửi không phải chờ). Thiết kế đề xuất, theo thứ tự ưu tiên:

1. **Nếu sửa được fraud-detection**: mở một API chấm điểm đồng bộ (HTTP/gRPC), timeout 300 ms, circuit breaker, chính sách `UNKNOWN` rõ ràng. Vẫn bắn event `FundTransferred` qua outbox để fraud-detection học và chấm điểm hậu kiểm.
2. **Nếu không sửa được**: request-reply qua Kafka bằng `ReplyingKafkaTemplate` hoặc reply partition theo instance (phương án A/B), topic command riêng, key là tài khoản, timeout nghiệp vụ 1–2 s, thread chờ không phải thread servlet (hoặc virtual thread của Java 21 với `spring.threads.virtual.enabled=true`), kết quả timeout → `PENDING_REVIEW`.
3. **Nếu nghiệp vụ chấp nhận**: đổi UX sang bất đồng bộ: trả `202`, giao dịch ở `PENDING`, đẩy kết quả cho app. Đây là lựa chọn bền nhất khi fraud-detection có thể mất nhiều giây.

| Kiểu hỏng | Thiết kế gốc | Thiết kế đề xuất |
| --- | --- | --- |
| Fraud chậm 10 s | Thread treo, trả 200 rỗng sau 5,5 phút | Timeout 2 s → `PENDING_REVIEW` |
| Fraud chết | Mọi request treo, cạn thread pool | Circuit breaker mở, áp chính sách `UNKNOWN` ngay |
| Reply mất (crash sau commit) | Fail-open | Timeout → `PENDING_REVIEW`, hậu kiểm bù |
| Gửi command thất bại | Không ai biết, vẫn chờ | Future hoàn thành bằng lỗi ngay |
| Reply trùng | Ghi đè khoá Redis (vô hại) | Future đã xong, reply thứ hai bị bỏ |
| Ghi DB xong, Kafka lỗi | Mất event | Outbox gửi lại |

:::tradeoff[Có nên làm request-reply đồng bộ qua Kafka?]{level=senior}
- **Nên tránh khi**: có thể gọi trực tiếp bằng HTTP/gRPC; người dùng đang chờ với ngân sách dưới vài trăm ms; chỉ có một bên nhận. Kafka thêm hai chặng broker, một kho tương quan và coupling thời gian mà không đem lại lợi ích của messaging.
- **Chấp nhận được khi**: bên kia chỉ nói Kafka (hệ thống cũ, đội khác); cần buffer khi bên kia quá tải; muốn giữ dòng command để audit/replay. Khi đó dùng `ReplyingKafkaTemplate` hoặc reply partition theo instance, timeout nghiệp vụ ngắn, kết quả `UNKNOWN` tường minh.
- **Tốt nhất khi được đổi sản phẩm**: UX bất đồng bộ (`202` + trạng thái + push), để Kafka làm đúng việc của nó.
:::

## Bài tập

### Bài 1: Sửa vòng chờ mà không đổi kiến trúc

Giữ Redis làm kho tương quan. Viết lại vòng chờ sao cho: ngân sách 1 500 ms, khoảng cách giữa hai lần kiểm tra không quá 50 ms, luôn kiểm tra lần cuối trước khi báo timeout, và không chiếm thread servlet quá ngân sách. Tính số lệnh Redis tối đa cho một request.

**Lời giải.** Cách ít thay đổi nhất là bỏ poll, dùng chờ chặn có timeout: instance nhận reply làm `RPUSH reply:<id> <value>` rồi `EXPIRE reply:<id> 10`; instance chờ gọi `BLPOP reply:<id> 1.5`. Một lệnh Redis cho mỗi request, reply được thấy ngay khi có, timeout chính xác. Nếu buộc phải poll: delay `min(10 × 2^n, 50)` ms, `deadline = start + 1500`, vòng lặp `while (now < deadline)`, sau vòng lặp `GET` thêm một lần. Số lệnh tối đa ≈ 4 (10, 20, 40 ms) + (1 500 − 70)/50 ≈ 29 + 1 ≈ 34 lệnh. Thread vẫn bị giữ tối đa 1,5 s, nên giới hạn số request đồng thời của endpoint này (bulkhead) hoặc chạy trên virtual thread.

### Bài 2: Viết hợp đồng message cho fraud-check

Viết header và body cho command và reply, nói rõ ai đặt trường nào, và fraud-detection làm gì với command đã quá hạn.

**Lời giải.**

- Command (topic `fraud-check.commands`, key `debit_account`). Header do bên gọi đặt: `ce_id` (UUID), `ce_type=wallet.fraud-check.requested.v1`, `correlation-id`, `reply-topic`, `reply-partition`, `deadline` (epoch ms), `traceparent`. Body: `transaction_id`, hai tài khoản, `amount` (số nguyên, đơn vị nhỏ nhất), `currency`, `created_at`.
- Reply (topic và partition lấy từ header của command). Header: `ce_id` mới, `ce_type=fraud-check.completed.v1`, `correlation-id` **chép nguyên**. Body: `verdict` (`APPROVED|REJECTED|REVIEW`), `score`, `reasons[]`, `model_version`.
- Command có `deadline < now` thì bỏ qua và tăng metric "expired". Chấm điểm idempotent theo `transaction_id` để command gửi lại không bị đếm hai lần.

## Câu hỏi phỏng vấn

### Junior

:::interview[Event và command khác nhau thế nào?]{level=junior}
Event mô tả điều đã xảy ra (`FundTransferred`), bất biến, bên gửi không biết ai nghe và không chờ trả lời. Command yêu cầu một bên cụ thể làm gì đó (`CheckFraud`), có thể bị từ chối và thường cần kết quả. Vì vòng đời, chủ sở hữu và số consumer khác nhau nên thường để ở topic khác nhau.
:::

:::interview[Correlation id dùng để làm gì trong request-reply?]{level=junior}
Để ghép reply với đúng request đang chờ. Bên gọi sinh một id duy nhất, gửi kèm request (thường trong header), bên trả lời chép nguyên id đó vào reply. Bên gọi giữ một map `id → future` (hoặc khoá trong kho dùng chung) và hoàn thành future khi reply có id khớp.
:::

### Mid

:::interview[Nhiều instance cùng chờ reply qua Kafka, làm sao reply về đúng instance?]{level=mid}
Ba cách: (1) mỗi instance một consumer group riêng trên topic reply, nhận mọi reply và bỏ phần không phải của mình (đơn giản, tốn N lần đọc); (2) mỗi instance sở hữu một partition reply, request mang header reply-partition, instance đọc bằng `assign()` (hiệu quả, cần danh tính ổn định); (3) consumer group chung và một kho tương quan dùng chung như Redis (ai nhận cũng ghi vào kho, instance chờ đọc từ kho), thêm một hệ thống vào đường găng.
:::

:::interview[Dual write là gì và outbox giải quyết nó thế nào?]{level=mid}
Dual write là ghi vào hai hệ thống (DB và Kafka) mà không có transaction chung, nên một bên có thể thành công còn bên kia thất bại. Outbox ghi dữ liệu nghiệp vụ và message cần gửi vào cùng DB trong một transaction; một relay (polling hoặc CDC) đọc outbox và gửi sang Kafka. Kết quả là at-least-once, consumer cần khử trùng theo id message.
:::

:::interview[Thread pool của servlet bị cạn vì chờ reply, bạn xử lý thế nào?]{level=mid}
Trước hết đặt timeout nghiệp vụ ngắn và tường minh. Sau đó không chặn thread nền tảng: trả `CompletableFuture`/`DeferredResult` từ controller (Spring MVC hỗ trợ xử lý bất đồng bộ), hoặc dùng virtual thread (Java 21, `spring.threads.virtual.enabled=true`) để thread chờ rẻ. Thêm bulkhead giới hạn số request đồng thời của endpoint này để nó không kéo chết endpoint khác, và circuit breaker khi bên kia lỗi liên tục.
:::

### Senior

:::interview[Bạn có đồng ý gọi fraud-check đồng bộ qua Kafka không?]{level=senior}
Không làm mặc định. Request-reply qua Kafka thêm hai chặng broker, một kho tương quan và coupling thời gian, mà người dùng vẫn phải chờ. Nếu sửa được fraud-detection thì gọi HTTP/gRPC với timeout và circuit breaker, vẫn bắn event qua outbox cho hậu kiểm. Nếu bên kia chỉ nói Kafka thì dùng `ReplyingKafkaTemplate` hoặc reply partition theo instance, topic command riêng, timeout 1–2 s, kết quả `UNKNOWN` có chính sách rõ. Nếu sản phẩm cho phép, chuyển sang UX bất đồng bộ.
:::

:::interview[Fraud-check timeout thì giao dịch đi đâu?]{level=senior}
Đó là quyết định nghiệp vụ, phải viết ra. Các lựa chọn: fail-closed (từ chối), fail-open (cho qua), hoặc lai: cho qua dưới hạn mức hoặc với người dùng tin cậy, còn lại `PENDING_REVIEW` và kiểm tra bù khi fraud sống lại. Kỹ thuật thì kết quả phải có trạng thái thứ ba `UNKNOWN`, không bao giờ để timeout biến thành `null` hay "sạch". Theo dõi tỉ lệ `UNKNOWN` như một chỉ số rủi ro.
:::

:::interview[Vì sao Kryo với `setRegistrationRequired(false)` là rủi ro?]{level=senior}
Dữ liệu chứa tên class và Kryo sẽ khởi tạo bất kỳ class nào trên classpath khi đọc, nên ai ghi được vào Redis có thể ép service khởi tạo class tuỳ ý: cùng họ lỗ hổng với Java deserialization. Ngoài ra định dạng gắn chặt với cấu trúc class, rolling deploy đổi field là instance cũ/mới không đọc được dữ liệu của nhau. Dùng JSON với kiểu cố định, hoặc bắt buộc đăng ký class, và bảo vệ Redis bằng ACL/TLS.
:::

:::interview[Relay outbox gửi trùng thì sao, idempotent producer có giúp không?]{level=senior}
Relay chết sau khi Kafka ack nhưng trước khi đánh dấu đã gửi thì lô đó được gửi lại. Idempotent producer chỉ khử trùng các lần retry nội bộ của **cùng một** producer session (PID + sequence), không khử được hai lần `send` từ hai session. Transactional producer cũng không gộp được với transaction của DB. Vì vậy consumer khử trùng theo id message (bảng processed-message với unique constraint trong cùng transaction với tác dụng nghiệp vụ).
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| request-reply | /rɪˈkwest rɪˈplaɪ/ | mô hình gửi yêu cầu và chờ trả lời | "Request-reply over Kafka adds two broker hops to every call." |
| correlation id | /ˌkɒrəˈleɪʃn aɪ diː/ | mã ghép cặp request và reply | "The responder copies the correlation id into the reply header." |
| command | /kəˈmɑːnd/ | lệnh yêu cầu làm gì đó | "A command has exactly one owner and can be rejected." |
| fail-open | /feɪl ˈəʊpən/ | lỗi thì cho qua | "Returning null on timeout made the fraud check fail open." |
| fail-closed | /feɪl kləʊzd/ | lỗi thì chặn lại | "Above the limit we fail closed and hold the payment for review." |
| thread exhaustion | /θred ɪɡˈzɔːstʃən/ | cạn thread | "A five-minute wait on servlet threads leads to thread exhaustion." |
| backoff | /ˈbækɒf/ | giãn thời gian giữa các lần thử | "An uncapped backoff doubled the observed latency." |
| dual write | /ˈdjuːəl raɪt/ | ghi hai hệ thống không có transaction chung | "Writing to the database and Kafka separately is a dual write." |
| transactional outbox | /trænˈzækʃənl ˈaʊtbɒks/ | bảng outbox ghi cùng transaction | "We moved to a transactional outbox to stop losing events." |
| change data capture | /tʃeɪndʒ ˈdeɪtə ˈkæptʃə/ | đọc thay đổi từ log của DB | "Change data capture removes the polling load from the outbox table." |
| temporal coupling | /ˈtempərəl ˈkʌplɪŋ/ | phụ thuộc về thời gian, hai bên phải cùng sống | "A synchronous call over a broker still has temporal coupling." |
| bulkhead | /ˈbʌlkhed/ | vách ngăn giới hạn tài nguyên | "A bulkhead caps concurrent fraud checks so other endpoints survive." |

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
