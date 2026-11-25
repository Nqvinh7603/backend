---
title: "Kafka trong thực tế (2): dual write, exactly-once và thứ tự message"
description: "Dual write giữa database và Kafka (vì sao emit trước hay bọc transaction đều hỏng, transactional outbox với Debezium), exactly-once cho luồng Kafka sang Kafka và luồng ghi ra database, và giữ thứ tự message từ producer tới consumer."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [kafka, dual-write, transactional-outbox, exactly-once, message-ordering, debezium]
---

> Cụm bài **Kafka: bài toán và pattern**: [1. Số partition, message lớn, lag và tác vụ chạy lâu](/posts/kafka-so-partition-lag-va-tac-vu-dai) · **2. Dual write, exactly-once và thứ tự message**

Ba câu hỏi khó nhất của hệ thống dùng message: ghi DB và gửi event không lệch, xử lý mỗi message đúng một lần, và giữ thứ tự. Bài này trả lời bằng cơ chế cụ thể của Kafka và giới hạn của chúng. Consumer idempotent và idempotent producer có ở [Idempotency phần 2](/posts/idempotency-kafka-va-ipn-thanh-toan).

:::summary
- Không transaction nào bao cả DB lẫn Kafka; ghi DB rồi gửi event sẽ có lúc lệch.
- Hai lần ghi vào Kafka: Kafka transaction. DB + Kafka: transactional outbox với CDC.
- Exactly-once của Kafka chỉ phủ Kafka → Kafka; có side effect thì at-least-once + consumer idempotent.
- At-least-once: producer `acks=all` + retry + idempotence; consumer commit **sau** khi xử lý.
- Kafka chỉ giữ thứ tự trong partition: cùng key + idempotent producer + xử lý tuần tự.
- Bẫy số 1: tưởng "Kafka có exactly-once" thì email, chuyển tiền, ghi DB cũng chỉ một lần.

**Hình dung:** outbox là phiếu gửi hàng dán vào hoá đơn: thu tiền và lập phiếu cùng lúc, shipper (CDC) lấy sau và có thể giao hai lần.
:::

::::sheet
### Dual write là gì
**Dual write** là một thao tác phải ghi vào hai nơi và cần cả hai cùng thành công hoặc cùng không. Hai lần đều vào Kafka thì **Kafka transaction** lo được; DB cộng Kafka thì không có transaction chung.

- Ghi DB rồi gửi event: gửi lỗi, DB đã đổi
- Gửi event rồi ghi DB: DB lỗi, event đã đi
- `@Transactional` quanh `send()`: commit lỗi, event vẫn đi

### Transactional outbox
Ghi trạng thái và một dòng vào bảng **`outbox`** trong **cùng** transaction DB; **CDC** (Debezium đọc WAL) đẩy dòng đó ra Kafka. Giá phải trả: trễ và at-least-once.

```mermaid
flowchart TD
  S["Service"] -->|"một transaction"| DB["Bảng balance + bảng outbox"]
  DB -->|"CDC đọc WAL"| K["Kafka topic"]
  K --> C["Consumer idempotent"]
```

### Exactly-once nói cho đúng
Exactly-once của Kafka chỉ phủ luồng **Kafka → Kafka** (ghi Kafka và commit offset). Luồng có side effect như ghi DB, gửi email thì là **at-least-once + consumer idempotent**.

| Luồng | Cách làm |
| --- | --- |
| Kafka → Kafka | Kafka transaction |
| Kafka → DB, email | At-least-once + idempotent |

### Không mất message
At-least-once cần cả hai đầu. Producer mất khi không retry hoặc leader chết trước khi follower chép; consumer mất khi **commit trước khi xử lý**.

- Producer: `acks=all`, bật idempotence, retry
- Topic: RF 3, `min.insync.replicas=2`
- Consumer: commit sau khi xử lý, `group.id` cố định
- Chặn trùng: unique constraint hoặc ghi đè

### Thứ tự message
Kafka chỉ giữ thứ tự **trong một partition**. Phần lớn bài toán chỉ cần thứ tự theo từng đơn, từng người: cho cùng **key** để vào cùng partition.

```java
// key = orderId: mọi event của đơn vào một partition
kafkaTemplate.send("orders", order.id(), event);
// consumer: xử lý tuần tự trong partition,
// kiểm version để bỏ event cũ tới muộn
```

### Ghi nhớ
- Không có transaction chung cho DB và Kafka.
- DB + Kafka: dùng transactional outbox.
- Exactly-once chỉ phủ Kafka → Kafka.
- Thứ tự đầu-cuối: cùng key, idempotent producer, xử lý tuần tự.
### Điểm phỏng vấn
- Bọc `send()` trong transaction DB được không? → Không; Kafka không tham gia transaction DB.
- Có exactly-once, sao vẫn idempotent? → Ghi DB nằm ngoài transaction Kafka.
- Nhược điểm của outbox? → Trễ thêm, bảng phình, chỉ at-least-once.
### Lỗi thường gặp
- Tin "Kafka exactly-once" nghĩa là email, chuyển tiền chỉ xảy ra một lần.
- Commit offset trước khi xử lý xong, consumer chết là mất message.
- Gửi không có key rồi mong event một đơn đúng thứ tự.
::::


## 1. Dual write: hai kiểu

**Ý chính:** một quy trình ghi hai nơi, cần cùng thành hoặc cùng bại; DB + Kafka không có transaction chung.

| Kiểu | Ví dụ | Cách lo |
| --- | --- | --- |
| Cùng hệ (united) | Ghi topic `orders` và `audit` | **Kafka transaction** (từ 0.11) |
| Khác hệ (separate) | Lưu DB rồi phát event sang Kafka, email service… | Không có transaction chung; phổ biến nhất |

Ví dụ: trừ số dư trong DB rồi phát `BillPaid`. Service chết giữa hai bước thì tiền đã trừ mà hoá đơn không được gạch nợ.

::::deep[Vì sao dual write đáng sợ]
- Kafka thời đầu không có cách rollback lần ghi đã thành công.
- Hai hệ khác nhau không liên kết nên không thể có transaction chung.
- Lỗi hiếm, nhưng hậu quả nặng và rất khó phát hiện, khó sửa.
::::

## 2. Hai cách sửa sai

**Ý chính:** đảo thứ tự hay bọc trong transaction DB chỉ dời chỗ hỏng.

| Cách | Hỏng khi |
| --- | --- |
| Emit trước, lưu sau | Chết giữa hai bước: event đã đi, trạng thái không đổi (gạch nợ hoá đơn chưa trả) |
| `BEGIN`, lưu, emit, `COMMIT` | Emit xong mà `COMMIT` lỗi: DB rollback, event đã đi; transaction còn bị giữ mở khi chờ Kafka |

:::pitfall[`@Transactional` quanh `kafkaTemplate.send()` không làm hai lần ghi nguyên tử]{level=mid}
`send()` trong method `@Transactional` chỉ gửi event **trong lúc** transaction còn mở; commit lỗi thì event vẫn nằm trong Kafka. `@TransactionalEventListener(phase = AFTER_COMMIT)` hỏng chiều ngược lại: chết trước khi gửi là mất event.
:::

## 3. Bốn lối ra và transactional outbox

**Ý chính:** outbox là lựa chọn thẳng thắn nhất cho DB + Kafka; nhiều service cùng đổi dữ liệu thì cần saga ([distributed transaction: 2PC, saga, outbox](/posts/distributed-transaction-saga-2pc-outbox)).

| Pattern | Ý tưởng | Đánh giá |
| --- | --- | --- |
| Listen to yourself | Chỉ gửi event, service tự consume để cập nhật DB | Đọc ngay sau ghi không thấy |
| Event sourcing | Event là nguồn sự thật | Mạnh nhưng phức tạp |
| CDC trên bảng nghiệp vụ | Debezium đọc WAL của bảng `balance` | Event là "dòng thay đổi", không phải event nghiệp vụ |
| Transactional outbox | Ghi trạng thái + dòng `outbox` trong **cùng** transaction; CDC phát event | Bạn kiểm soát event; giá là trễ và at-least-once |

```mermaid
flowchart LR
  H[Handler] -->|1 BEGIN: UPDATE balance + INSERT outbox, COMMIT| DB[(PostgreSQL)]
  DB -->|2 WAL stream| CDC[Debezium trên Kafka Connect]
  CDC -->|3 phát event| T[(topic bill-events)]
```

Bảng outbox lưu sẵn **bytes đã mã hoá** để connector đẩy thẳng ra Kafka:

```sql
CREATE TABLE outbox (
  id         uuid PRIMARY KEY,
  topic      varchar(255) NOT NULL,
  key        bytea,          -- vd account_id, quyết định partition và thứ tự
  value      bytea NOT NULL, -- event đã serialize (Avro/Protobuf/JSON)
  headers    bytea,
  created_at timestamptz NOT NULL DEFAULT now()
);
```

| Cái giá của outbox | Chi tiết |
| --- | --- |
| Trễ | Thêm bước đọc WAL, thường vài chục đến vài trăm ms |
| Bảng phình to | Chậm DB nếu không dọn |
| At-least-once | Connector phát lại sau restart; consumer phải idempotent |

:::tradeoff[Outbox hay CDC trực tiếp trên bảng nghiệp vụ]{level=senior}
**CDC trực tiếp** không sửa code ghi, hợp đồng bộ sang search hay data warehouse, nhưng event lộ cấu trúc bảng. **Outbox** tốn một bảng, đổi lại event là hợp đồng nghiệp vụ ổn định. Giữa các service, mình chọn outbox.
:::

::::deep[Vận hành outbox: thứ tự, dọn bảng, polling relay]
- **Thứ tự**: Debezium đọc WAL theo thứ tự commit, và dùng cột `key` làm key Kafka, nên event cùng tài khoản vào cùng partition theo đúng thứ tự commit. Hai transaction song song cho cùng tài khoản thì thứ tự là thứ tự commit, cần khoá dòng tài khoản nếu thứ tự nghiệp vụ quan trọng.
- **Dọn bảng**: Debezium đọc từ WAL chứ không đọc bảng, nên có thể `INSERT` rồi `DELETE` ngay trong cùng transaction: WAL vẫn có lệnh insert để phát, bảng luôn gần rỗng. Cách khác: xoá theo lô dòng cũ hơn N giờ, hoặc partition bảng theo ngày và drop partition cũ.
- **Debezium Outbox Event Router**: một SMT (single message transform) có sẵn, đọc các cột kiểu `aggregatetype`, `aggregateid`, `payload` và định tuyến sang topic tương ứng.
- **Polling relay** (không có CDC): một job `SELECT ... WHERE published_at IS NULL ORDER BY id LIMIT 500 FOR UPDATE SKIP LOCKED`, gửi Kafka, rồi đánh dấu `published_at`. Dễ dựng hơn, nhưng tải DB cao hơn, trễ bằng chu kỳ poll, và nhiều relay song song có thể đảo thứ tự.
- **MySQL/TiDB**: Debezium đọc binlog của MySQL; TiDB có TiCDC phát thẳng ra Kafka.
::::

::::deep[Chi tiết bốn pattern và outbox]
- Outbox chỉ giữ DB và Kafka của **một** service khớp nhau.
- Listen to yourself: trạng thái cập nhật trễ; ít khi thực tế. Event sourcing: trạng thái dựng lại từ event, xử lý lỗi khó, chỉ hợp vài bài toán. CDC trên bảng nghiệp vụ: đơn giản.
- Bảng outbox nên đơn giản; connector không cần hiểu nội dung event.
- Công cụ: Debezium làm connector, Kafka Connect để chạy nó, Strimzi để quản lý trên Kubernetes.
- CDC trực tiếp: đổi tên cột là phá consumer, và một thao tác nghiệp vụ chạm ba bảng thành ba event rời. Outbox tốn thêm một dòng code mỗi lần ghi; event do bạn đặt tên và version.
::::

## 4. Exactly-once: hai loại luồng

**Ý chính:** exactly-once không đến từ một tham số mà từ ghép nhiều cơ chế, tuỳ luồng Kafka → Kafka hay có side effect.

```mermaid
flowchart LR
  A[(topic A)] --> S0[stage 0]
  S0 --> B[(topic B)]
  B --> S1[stage 1]
  S1 -->|side effect| DB[(DB)]
```

| Luồng | Ví dụ | Cách đạt exactly-once |
| --- | --- | --- |
| Aggregation flow | topic A → stage 0 → topic B | Kafka transaction: ghi output + commit offset input cùng transaction; đọc `isolation.level=read_committed` |
| Sink flow (phổ biến) | topic B → stage 1 → DB | **at-least-once (không mất) + consumer idempotent (bỏ trùng)** |

::::deep[Kafka transaction cho luồng consume-transform-produce]
```java
producer.initTransactions(); // transactional.id cố định cho mỗi instance
while (running) {
  var records = consumer.poll(Duration.ofMillis(200));
  if (records.isEmpty()) continue;
  producer.beginTransaction();
  try {
    for (var r : records) producer.send(new ProducerRecord<>("topic-b", r.key(), transform(r.value())));
    producer.sendOffsetsToTransaction(nextOffsets(records), consumer.groupMetadata());
    producer.commitTransaction();
  } catch (ProducerFencedException e) {
    throw e; // đã có instance khác cùng transactional.id: dừng hẳn
  } catch (KafkaException e) {
    producer.abortTransaction(); // rồi seek lại offset đã commit để xử lý lại
  }
}
```

- **Fencing**: `transactional.id` cố định giúp broker chặn "zombie" (instance cũ chưa chết hẳn) bằng epoch.
- **Consumer phía sau** phải đặt `isolation.level=read_committed`, nếu không vẫn đọc thấy dữ liệu của transaction bị abort.
- **Giới hạn**: chỉ phủ ghi vào Kafka và offset. Gọi API, ghi DB, gửi email trong `transform` vẫn có thể lặp lại khi abort và xử lý lại. Kafka Streams bật cái này bằng `processing.guarantee=exactly_once_v2`.
::::

::::deep[Vì sao cần ghép nhiều cơ chế]
- Mạng chập chờn, consumer chết và retry đều sinh trùng trong pipeline event.
- Sink flow có side effect ngoài Kafka nên Kafka transaction không phủ được.
- Hay gặp cách viết "at-least-once + at-most-once"; cách nói chính xác hơn là không mất ở mọi chặng, và mỗi lần xử lý lặp lại không tạo thêm tác dụng.
::::

### 4.1. Không mất ở producer

**Ý chính:** retry, `acks=all` và idempotence.

| Cấu hình | Ghi chú |
| --- | --- |
| `retries` | Mặc định `Integer.MAX_VALUE` từ Kafka 2.1; chỉnh `delivery.timeout.ms` (120 giây) thay vì đếm lần |
| `acks=all` | Mọi replica trong ISR đã có record; đi cùng `min.insync.replicas=2` với RF 3 |
| `enable.idempotence=true` | Mặc định từ 3.0; bỏ bản trùng do retry, giữ thứ tự |

::::deep[Producer mất message khi nào]
- Producer mất message khi gửi lỗi mạng mà không retry, hoặc leader chết trước khi follower kịp chép.
- `retries` hay được khuyên đặt 30; thời gian retry thật sự bị chặn bởi `delivery.timeout.ms` (mặc định 120 giây).
- `acks=all`: leader chỉ xác nhận khi mọi replica trong ISR đã có record.
- Idempotence giữ thứ tự trong partition.
::::

### 4.2. Không mất ở consumer

**Ý chính:** commit sau khi xử lý, giữ `group.id` cố định.

Auto-commit chỉ an toàn khi xử lý đồng bộ trong vòng poll: nó commit offset batch trước ở lần `poll()` kế. Giao record cho thread khác rồi poll tiếp thì commit cả record chưa xong. Spring Kafka mặc định tắt auto-commit (xem [bài cấu hình](/posts/cau-hinh-kafka-theo-muc-tieu)).

::::deep[Consumer mất message khi nào]
- Consumer mất message khi commit trước khi xử lý xong, hoặc mỗi lần khởi động dùng group mới.
- Hay gặp lời khuyên bật auto-commit; chỉ đúng với xử lý đồng bộ.
- Spring Kafka để container commit sau listener.
::::

### 4.3. Consumer idempotent

**Ý chính:** at-least-once chắc chắn sinh trùng; consumer có side effect phải idempotent.

- **Ghi đè vô hại**: `UPDATE order SET status = 'PAID'` chạy hai lần vẫn đúng; thêm điều kiện version để event cũ không đè event mới.
- **Chặn trùng**: unique constraint trên `request_id`, insert trùng thì bỏ, cùng transaction với side effect.

:::pitfall[Exactly-once của Kafka không phủ side effect ra ngoài]{level=senior}
`enable.idempotence` chặn trùng **trong log Kafka**, Kafka transaction chặn trùng **giữa các topic Kafka**. Consumer chết sau khi ghi DB, trước khi commit offset, sẽ nhận lại record đó; mọi sink có tác dụng thật vẫn cần idempotency ở tầng ứng dụng.
:::

::::deep[Chi tiết consumer idempotent]
- Ghi đè vô hại cần cẩn thận với event cũ đến muộn ghi đè event mới.
- Chặn trùng: mỗi message có id (UUID hoặc id nghiệp vụ); bảng giao dịch có unique constraint, insert trùng thì bắt lỗi và bỏ qua.
- Không cơ chế nào của Kafka biết bạn đã ghi DB hay gọi cổng thanh toán.
- Chi tiết (bảng `processed_message`, giữ bao lâu, trùng do producer sinh message mới) ở [Idempotency phần 2](/posts/idempotency-kafka-va-ipn-thanh-toan).
::::

## 5. Thứ tự message

**Ý chính:** Kafka chỉ đảm bảo thứ tự trong một partition; hầu hết bài toán chỉ cần thứ tự từng phần, nên dùng key.

| | Thứ tự toàn phần (total order) | Thứ tự từng phần (partial order) |
| --- | --- | --- |
| Biết gì | Thứ tự của mọi event | Thứ tự giữa event liên quan |
| Trong Kafka | Topic **một** partition, bỏ song song | Cùng key → cùng partition; thường là đủ |

Đừng sắp bằng `created_at` từ nhiều máy: đồng hồ lệch và có thể lùi. Dùng số thứ tự, version, hoặc offset.

| Chặng | Điều kiện cho thứ tự đầu-cuối |
| --- | --- |
| 1. Producer | Cùng key → cùng partition; `enable.idempotence=true` để retry không đảo thứ tự |
| 2. Broker | Thứ tự trong partition là thứ tự offset |
| 3. Consumer | Mỗi partition một consumer; xử lý tuần tự theo key, không đổ vào thread pool |

:::tradeoff[Thứ tự theo key hay song song cao trong consumer]{level=senior}
Tuần tự cả partition đơn giản nhất nhưng throughput bị chặn bởi số partition. Song song **theo key** (Confluent Parallel Consumer) tăng song song, đổi lại phải tự quản offset. Mình bắt đầu tuần tự, chỉ chuyển khi đo thấy cần.
:::

::::deep[Những thứ âm thầm phá thứ tự]
- **Tăng số partition**: key đổi partition, event mới của một key có thể được xử lý trước event cũ còn nằm ở partition cũ.
- **Retry topic không chặn** (`@RetryableTopic`): record lỗi đi đường vòng, record sau cùng key đi trước. Với event cần thứ tự, dùng retry chặn rồi DLT.
- **Nhiều producer cho cùng key** (hai instance cùng phát event cho một đơn hàng): thứ tự giữa hai producer là thứ tự tới broker, không phải thứ tự nghiệp vụ. Gán một chủ cho mỗi aggregate, hoặc đính version.
- **Phòng thủ ở consumer**: lưu version cuối đã áp dụng cho mỗi aggregate, bỏ event có version nhỏ hơn hoặc bằng. Cách này chịu được cả trùng lẫn đảo thứ tự.
::::

::::deep[Chi tiết về thứ tự]
- Thứ tự quan trọng: trong game, chuỗi "lên, nhảy, rẽ trái" quyết định trạng thái; trong đơn hàng, "đặt, trả tiền, giao, nhận" là vòng đời.
- Hệ phân tán không có đồng hồ chung chỉ có được thứ tự từng phần; hành động của người chơi này không liên quan người chơi khác.
- Tắt idempotence mà `max.in.flight.requests.per.connection > 1` thì batch sau có thể vào trước batch đang retry.
- Mỗi partition chỉ một consumer trong group; đổ record vào thread pool là mất thứ tự.
- Song song theo key: mỗi key một hàng đợi trong một partition, giữ thứ tự từng key; chỉ commit tới offset mà mọi record trước nó đã xong.
::::

## 6. Request-reply qua Kafka

**Ý chính:** Kafka là đường một chiều; hỏi-đáp làm được nhưng thường không nên.

Cần topic request và reply riêng, `message_id` và `original_message_id` để ghép, và chỗ giữ reply. Buộc phải làm thì đóng gói phần client thành thư viện dùng chung.

::::deep[Thiết kế request-reply đầy đủ]
- Phải thêm topic reply, id để ghép cặp và chỗ chờ kết quả.
- Nơi giữ reply cục bộ (Guava cache có TTL) với polling hoặc callback `CompletableFuture`.
- Nhiều instance: mỗi instance một group thì tốn, chung group thì reply về nhầm instance.
- Lối ra: kho reply dùng chung (Redis), gửi reply vào partition cố định, hoặc "return address" (đính địa chỉ của requestor để replier gọi HTTP về).
::::

## Bài tập

### Bài 1: Review một service chuyển tiền

Service `transfer` làm: `@Transactional` { trừ tiền tài khoản A; cộng tiền tài khoản B; `kafkaTemplate.send("transfer-events", event)` }. Consumer `notification` nhận event, gửi push notification, auto-commit bật. Chỉ ra mọi chỗ có thể lệch, trùng hoặc mất, và đề xuất thiết kế sửa.

::::deep[Lời giải Bài 1]
**Vấn đề:**

1. **Dual write**: event gửi trong transaction DB. Commit DB lỗi thì event đã đi (thông báo chuyển tiền chưa xảy ra). Gửi lỗi thì tuỳ code: có thể rollback chuyển tiền vì lỗi Kafka, hoặc nuốt lỗi và mất event (`send()` bất đồng bộ nên `try/catch` không bắt được lỗi broker).
2. **Không có key**: event của cùng tài khoản rải nhiều partition, mất thứ tự.
3. **Consumer**: auto-commit kèm xử lý đồng bộ là at-least-once, nên push có thể gửi trùng; không có dedupe.

**Sửa:**

- Ghi bảng `outbox` (key = `transfer_id` hoặc `account_id`) trong cùng transaction với hai lệnh cập nhật số dư; Debezium phát ra `transfer-events`.
- Producer của Debezium: `acks=all`, idempotence bật.
- Consumer: tắt auto-commit, commit sau khi gửi push; dedupe theo `event_id` bằng bảng `processed_message` (unique) hoặc `SET NX` trong Redis có TTL, vì push không nằm trong transaction DB. Chấp nhận khả năng nhỏ gửi trùng khi Redis mất key: push là side effect chịu được trùng.
::::

### Bài 2: Exactly-once cho pipeline tính điểm thưởng

Pipeline: `orders` → service A cộng điểm theo đơn, ghi `points-delta` → service B đọc `points-delta`, cập nhật bảng `user_points` trong PostgreSQL. Thiết kế để mỗi đơn chỉ cộng điểm đúng một lần.

::::deep[Lời giải Bài 2]
- **A (Kafka → Kafka)**: Kafka transaction. `transactional.id` cố định theo instance, ghi `points-delta` và `sendOffsetsToTransaction` cho `orders` trong cùng transaction. Key = `user_id`. Hoặc viết A bằng Kafka Streams với `exactly_once_v2`.
- **B (Kafka → DB)**: đọc `read_committed`. Trong **một** transaction PostgreSQL: `INSERT INTO points_applied(order_id) ...` (unique `order_id`), nếu trùng thì bỏ; nếu không thì `UPDATE user_points SET points = points + :delta WHERE user_id = :u`. Commit DB rồi mới commit offset.
- **Biến thể mạnh hơn cho B**: lưu offset Kafka vào chính PostgreSQL trong cùng transaction (bảng `consumer_offsets(topic, partition, offset)`), khi khởi động `seek()` theo offset trong DB. Khi đó DB là nguồn sự thật duy nhất, không cần bảng dedupe theo đơn; nhưng vẫn nên giữ unique `order_id` để chống trùng do A phát lại.
::::

## Ghi nhớ

- [ ] "Emit trước" hay "bọc transaction DB" đều không sửa được dual write.
- [ ] DB + Kafka: outbox cùng transaction, Debezium đọc WAL; giá là trễ, bảng phình, at-least-once.
- [ ] Aggregation flow: Kafka transaction + `read_committed`.
- [ ] Sink flow: at-least-once + consumer idempotent.
- [ ] Không mất: `acks=all`, idempotence, commit sau xử lý; auto-commit nguy hiểm khi xử lý bất đồng bộ.
- [ ] Thứ tự đầu-cuối: cùng key, idempotent producer, tuần tự theo partition.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| dual write | /ˈdjuːəl raɪt/ | ghi hai nơi không có transaction chung | "Saving to the database and then publishing is a dual write." |
| transactional outbox | /trænˈzækʃənl ˈaʊtbɒks/ | bảng event ghi cùng transaction | "We write the event to an outbox table in the same transaction." |
| change data capture | /tʃeɪndʒ ˈdeɪtə ˈkæptʃə/ | bắt thay đổi từ log của DB | "Debezium does change data capture from the PostgreSQL WAL." |
| atomically | /əˈtɒmɪkli/ | nguyên tử, cùng thành hoặc cùng bại | "Both writes must happen atomically." |
| side effect | /saɪd ɪˈfekt/ | tác dụng ra bên ngoài | "Exactly-once in Kafka doesn't cover side effects like emails." |
| sink | /sɪŋk/ | đích ghi ra ngoài Kafka | "The sink flow writes to PostgreSQL, so the consumer must be idempotent." |
| fencing | /ˈfensɪŋ/ | chặn instance cũ (zombie) | "The transactional ID lets the broker fence zombie producers." |
| partial order | /ˈpɑːʃl ˈɔːdə/ | thứ tự từng phần | "We only need a partial order per account, not a global one." |
| total order | /ˈtəʊtl ˈɔːdə/ | thứ tự toàn phần | "Total order means one partition and no parallelism." |
| deduplicate | /diːˈdjuːplɪkeɪt/ | bỏ bản trùng | "We deduplicate with a unique constraint on the request ID." |
