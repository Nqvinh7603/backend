---
title: "Message broker: 4 bài toán của request-response và cách chọn broker"
description: "Vì sao cần message broker: bốn bài toán gọi đồng bộ không giải được, cái giá phải trả, event khác response thế nào, và cách chọn giữa database-as-queue, Redis, RabbitMQ, NATS, Pulsar và Kafka."
date: 2026-11-18
area: system-design
level: mid
kind: concept
series: backend-advanced
tags: [message-broker, async-messaging, pub-sub, load-leveling, skip-locked, rabbitmq]
---

> Cụm bài **Kafka và message broker**: **1. Message broker: 4 bài toán của request-response và cách chọn broker** · [2. Vì sao Kafka nhanh và bền: log, zero-copy, batching, replication](/posts/kafka-vi-sao-nhanh-va-ben) · [3. Cấu hình Kafka theo mục tiêu: throughput, latency, durability, availability](/posts/cau-hinh-kafka-theo-muc-tieu)

Gọi HTTP đồng bộ đủ dùng cho tới khi một đơn hàng phải báo cho năm hệ thống, một service chết kéo cả chuỗi, hoặc một đợt khuyến mãi làm database sập. Bài này nói bốn bài toán broker giải được, cái giá, và cách chọn broker theo đúng thứ tự. Nên đọc trước: [Web và REST API](/posts/web-va-rest-api) và phần `SKIP LOCKED` trong [Transaction, isolation level và locking](/posts/transaction-isolation-locking).

:::summary
- Request-response: latency là **tổng** các lần gọi, độ sẵn sàng là **tích**: ba service 99,9% còn ~99,7%.
- Broker giải bốn bài toán: chờ nhau, chết theo nhau, thêm bên nhận, traffic đột biến.
- Cái giá: eventual consistency, message trùng (consumer idempotent), thứ tự chỉ trong partition, debug khó.
- Chọn broker: **delivery guarantee → chức năng → hiệu năng → mở rộng → hệ sinh thái**; chỉ hiệu năng mua thêm được.
- Bẫy số 1: `save()` rồi `send()` là dual write, hai bên có thể lệch; dùng transactional outbox.

**Hình dung:** gọi đồng bộ là gọi điện thoại, cả hai phải rảnh cùng lúc; broker là bưu điện, người gửi bỏ thư rồi đi, người nhận lấy khi sẵn sàng.
:::

::::sheet
### Request-response và cái giá
Bên gọi **đứng chờ** response, nên chậm theo và chết theo mọi service nó gọi. Latency là **tổng** các lần gọi, độ sẵn sàng là **tích**.

| Ba service | Kết quả chuỗi |
| --- | --- |
| Mỗi cái 99,9% sẵn sàng | còn khoảng 99,7% |
| Mỗi cái 50 ms | chờ 150 ms |
| Một cái chết | cả chuỗi lỗi |

### Bốn bài toán broker giải
Bên gửi bỏ message vào **broker** rồi đi tiếp; broker lo chuyển tới từng bên nhận, như bưu điện.

- Chờ nhau → **bất đồng bộ**, API chỉ chờ ghi vài ms
- Chết theo nhau → **decoupling**, message nằm chờ trong broker
- Thêm bên nhận → **fan-out**, không sửa producer
- Traffic đột biến → **dàn đều tải** trước database

### Pub/sub và fan-out
Producer publish event vào topic, ai cần thì subscribe. Mỗi nhóm consumer nhận đủ mọi message; trong một nhóm, broker chia message cho các instance.

```mermaid
flowchart TD
  A["Order service"] -->|OrderCreated| X[("Topic orders")]
  X --> B["Inventory"]
  X --> C["Notification"]
  X --> D["Analytics"]
  X -.->|subscribe mới| E["Loyalty"]
```

### Cái giá khi vận hành
Broker đổi bốn lợi ích lấy độ phức tạp, độ trễ và chi phí. **Event** là sự việc đã xảy ra, bất biến, phát lại được; **command** là mệnh lệnh cho một bên.

| Cái giá | Cách sống chung |
| --- | --- |
| Message trùng (at-least-once) | consumer idempotent |
| Thứ tự chỉ trong một partition | chọn key đúng |
| `save()` rồi `send()` lệch nhau | transactional outbox |
| Poison message | dead letter queue |

### Chọn broker theo thứ tự
Hiệu năng mua thêm được; **đảm bảo giao nhận** và **chức năng** thì không. Lọc theo chúng trước, rồi mới benchmark.

```mermaid
flowchart TD
  A["Delivery guarantee"] --> B["Chức năng"]
  B --> C["Hiệu năng trên workload thật"]
  C --> D["Khả năng mở rộng"]
  D --> E["Hệ sinh thái"]
```

### Ghi nhớ
- Gọi trực tiếp khi cần kết quả để đi tiếp.
- Pub/sub khi chỉ báo một sự việc đã xảy ra.
- Bảng DB làm queue: `FOR UPDATE SKIP LOCKED`.
- Redis Pub/Sub: consumer offline là mất message.
### Điểm phỏng vấn
- Broker giải bài toán gì? → Bất đồng bộ, decoupling, fan-out, dàn đều tải.
- Event khác response? → Event bất biến, cho nhiều bên, phát lại được.
- `save()` rồi `send()` sai gì? → Dual write, dùng transactional outbox.
### Lỗi thường gặp
- Chọn broker "nhanh nhất" trước khi xét đảm bảo giao nhận.
- Gửi command rồi giữ request chờ reply: distributed monolith.
- Coi decoupling địa chỉ là xong, quên schema message vẫn là API.
::::

::::lab
**Nhiệm vụ:** Wallet publish `TransferCompleted` lên Kafka, `notification-service` đọc trong consumer group (Phase 3). Tắt notification: chuyển tiền vẫn chạy, thông báo tới trễ nhưng không mất.

**Tự viết:** publish sau commit, `@KafkaListener`, bản REST đồng bộ để so · **Được nhờ agent:** pom, compose Kafka KRaft, script đếm.

1. Tạo topic `wallet.transfer-completed` 3 partition; publish event sau commit, key là tài khoản gửi.
2. Tạo `notification-service` có `@KafkaListener` group `notification-service`, log `NOTIFY … late=… ms`.
3. Chuyển 5 lần, đếm dòng NOTIFY; tắt notification-service rồi chuyển thêm 10 lần.
4. Xem LAG bằng `kafka-consumer-groups.sh --describe`; bật lại service, xem lại LAG và log.
5. Đổi wallet sang gọi `POST /notifications` đồng bộ trong transaction; tắt notification, chuyển 10 lần, đếm `transfer` mới.

### Kết quả phải thấy
```text
== KAFKA: notification DOWN
transfers: 201x10
notified = 5
group notification-service: committed=5 log-end=15 LAG=10
notified = 15
group notification-service: committed=15 log-end=15 LAG=0
slowest notification late = 15106 ms
== REST: wallet calls notification-service inside the transfer
notification DOWN: 503x10
transfer rows added = 3  (3 + 0)
```

### Thử phá
Bật lại với group mới `notification-v2` và `auto-offset-reset=latest`: `notified` vẫn là 5, group cũ còn `LAG=10`, group mới `LAG=0`. 10 thông báo lúc tắt mất hẳn.

### Agent hỏi lại bạn
- Wallet commit xong thì crash trước `send()`: event mất, sửa bằng gì?
- Consumer xử lý xong, chết trước khi commit offset: rồi sao?
- Vì sao key là tài khoản gửi, mọi event ở đây vào partition nào?
::::

## 1. Request-response: đồng bộ, chặn và gắn chặt

**Ý chính:** bên gọi **đứng chờ** response, nên chậm theo và chết theo mọi service nó gọi.

```mermaid
sequenceDiagram
  participant A as Service A
  participant B as Service B
  participant C as Service C
  Note over A,C: Đồng bộ
  A->>B: request
  B-->>A: response (A bị chặn)
  A->>C: request
  C-->>A: response (A bị chặn)
  Note over A: rồi mới làm việc khác
  Note over A,C: Bất đồng bộ
  A-)B: message
  A-)C: message
  Note over A: làm việc khác ngay
  B--)A: kết quả (khi có)
  C--)A: kết quả (khi có)
```

Thời gian là **tổng** các lần gọi, xác suất thành công là **tích**: ba service 99,9% thì chuỗi còn ~99,7%.

::::deep[Đồng bộ, chặn, gắn chặt]
| Tính chất | Nghĩa là |
| --- | --- |
| Đồng bộ (synchronous) | Kết quả phải có ngay trong lúc gọi |
| Chặn (blocking) | Thread bên gọi bị giữ suốt lúc chờ, kể cả chờ mạng |
| Gắn chặt (coupling) | Phải biết địa chỉ, API, và sống cùng lúc với bên được gọi |

Khi một mắt xích là bên thứ ba ngoài tầm kiểm soát (cổng thanh toán, nhà mạng SMS), lời gọi đồng bộ cần tối thiểu timeout, retry và circuit breaker: [timeout, retry và circuit breaker](/posts/timeout-retry-va-circuit-breaker).
::::

## 2. Bài toán 01: gửi cùng một thông điệp tới nhiều service

**Ý chính:** gửi **một lần** tới broker rồi đi tiếp; broker lo chuyển tới từng bên nhận.

Order phải báo Inventory, Notification, Analytics: gọi ba lần, chờ ba lần. Broker chuyển thay bằng **push** (RabbitMQ) hoặc **pull** (Kafka).

**Lợi ích 1: bất đồng bộ.** API tạo đơn chỉ chờ ghi vào broker (vài ms).

## 3. Bài toán 02: phải biết nhau, và chết theo nhau

**Ý chính:** producer và consumer chỉ biết broker, không biết nhau, nên một bên chết không kéo bên kia.

B chậm thì thread A bị giữ, pool cạn, timeout lan lên client: **cascading failure**. Với broker, **producer** publish vào **topic**, **consumer** subscribe.

**Lợi ích 2: decoupling.** Consumer chết thì message nằm chờ, sống lại đọc tiếp từ chỗ dừng.

:::pitfall[Decoupling về địa chỉ không phải decoupling về dữ liệu]{level=senior}
Đổi kiểu `amount` từ số sang chuỗi làm vỡ mọi consumer. Coi schema là API: chỉ thay đổi tương thích, dùng schema registry (Avro, Protobuf, JSON Schema).
:::

::::deep[Push, pull và schema message]
- Order gọi trực tiếp thì phải xử lý ba kiểu lỗi. Push: broker đẩy tới consumer; pull: consumer tự kéo về. Latency API không phụ thuộc service chậm nhất phía sau.
- Gọi trực tiếp thì A phải biết địa chỉ B, C, D. Producer có thể publish vào topic, hoặc exchange/queue tuỳ broker. Producer chết thì consumer chỉ đơn giản là không có việc.
- Đổi tên một field cũng làm vỡ consumer, và lỗi chỉ lộ ra khi message đã nằm trong topic. Schema cần versioning; thay đổi tương thích là thêm field có default; schema registry chặn thay đổi phá vỡ ngay từ producer.
::::

## 4. Bài toán 03: thêm service mới mà không sửa service cũ

**Ý chính:** thêm bên nhận chỉ là thêm consumer subscribe topic; producer không đổi dòng nào.

Service điểm thưởng E cần biết mỗi đơn: gọi trực tiếp thì team Order phải sửa và deploy lại.

```mermaid
flowchart LR
  A[Order service] -->|publish OrderCreated| X[(Topic orders)]
  X --> B[Inventory]
  X --> C[Notification]
  X --> D[Analytics]
  X -.->|subscribe mới, không sửa A| E[Loyalty]
```

**Lợi ích 3: mở rộng.** Mỗi nhóm consumer nhận đủ mọi message (fan-out); trong nhóm, broker chia cho các instance.

:::tradeoff[Pub/sub fan-out hay gọi trực tiếp cho từng service]{level=mid}
| | Gọi trực tiếp (HTTP/gRPC) | Pub/sub |
| --- | --- | --- |
| Được | Dễ hiểu, dễ debug, có kết quả ngay | Thêm consumer không sửa producer; consumer chết không kéo producer |
| Mất | Biết mọi bên nhận, latency cộng dồn | Không ai "trả lời", luồng khó theo, eventual consistency |
| Dùng khi | **Cần kết quả để đi tiếp** (kiểm tồn kho) | Chỉ **báo một sự việc đã xảy ra** |
:::

::::deep[Consumer group và competing consumers]
- Gọi trực tiếp còn thêm một điểm lỗi, và muốn cân tải giữa nhiều instance của E thì A phải tự làm load balancing, việc không thuộc về A. Với pub/sub, A publish event vào topic X, ai cần thì subscribe X.
- **Kafka**: đó là **consumer group**, mỗi partition chỉ giao cho một consumer trong group.
- **RabbitMQ**: nhiều consumer cùng đọc một queue (competing consumers); fan-out dùng exchange gắn nhiều queue.
::::

## 5. Bài toán 04: traffic tăng đột biến làm sập database

**Ý chính:** đặt queue trước database: queue hấp thụ đỉnh, worker xả dần theo sức DB, không mất dữ liệu.

Event IoT hay click ghi thẳng vào DB: bình thường 2.000 ghi/giây, cao điểm 30.000, DB chịu ~8.000. Rate limiting bảo vệ DB nhưng **mất dữ liệu**; queue làm bộ đệm (load levelling) thì không.

```mermaid
flowchart LR
  D1[Thiết bị IoT] --> Q[(Queue / topic)]
  D2[App mobile] --> Q
  D3[Web tracking] --> Q
  Q -->|đọc theo tốc độ ổn định, ghi theo batch| W[Workers]
  W --> DB[(Database)]
```

**Lợi ích 4: độ tin cậy.** DB thấy tải đều như hồ chứa giữ lũ; worker ghi theo batch (500 dòng một `INSERT`), rẻ hơn nhiều so với 500 lần ghi lẻ.

::::deep[Rate limiting hay queue, và cách tính dung lượng queue cho đợt đỉnh]
:::tradeoff[Rate limiting hay queue làm bộ đệm khi traffic vượt sức chịu]{level=mid}
- **Rate limiting** phù hợp khi dữ liệu thừa có thể bỏ (request đọc, API công khai bị lạm dụng) hoặc khi client cần biết ngay là bị từ chối (HTTP 429). Đơn giản, không tốn hạ tầng mới, nhưng làm mất hoặc trì hoãn request.
- **Queue** phù hợp khi dữ liệu phải được giữ lại và chấp nhận xử lý trễ (event tracking, IoT, log, email). Không mất dữ liệu, nhưng thêm broker phải vận hành, kết quả bị trễ, và queue phải đủ dung lượng cho cả đợt đỉnh.
- Thường kết hợp cả hai. Tính dung lượng: đỉnh 30.000/giây kéo dài 10 phút, worker xả 8.000/giây, thì queue phải chứa khoảng (30.000 − 8.000) × 600 ≈ 13 triệu message và cần thêm khoảng 27 phút để xả hết.
:::

Rate limiting còn có thể bắt client retry. Pool cạn rồi DB sập, kéo theo cả các tính năng không liên quan **dùng chung database**. Giờ cao điểm hay chiến dịch marketing là lúc đỉnh hay tới.
::::

## 6. Message broker: định nghĩa, lợi ích và cái giá

**Ý chính:** broker đứng giữa nhận và chuyển message, đổi bốn lợi ích lấy độ phức tạp, độ trễ và chi phí vận hành.

| Khi vận hành | Cách sống chung |
| --- | --- |
| **Eventual consistency** | Chấp nhận dữ liệu khớp sau một khoảng trễ |
| **Message trùng** (at-least-once) | Consumer **idempotent**: xử lý lại không đổi kết quả |
| **Thứ tự** | Chỉ giữ trong một partition, hoặc queue có một consumer |
| **Debug khó** | Correlation id, distributed tracing |
| **Poison message** | Dead letter queue (DLQ) |

:::pitfall[Ghi database rồi publish message là dual write, có thể lệch nhau]{level=senior}
`orderRepository.save(order); kafkaTemplate.send("orders", event);`: commit xong mà publish lỗi thì không ai biết đơn tồn tại; publish trước rồi rollback thì ngược lại.

Chuẩn là **transactional outbox**: ghi event vào bảng `outbox` cùng transaction, relay (như Debezium) đẩy sang broker. Chi tiết: [dual write, exactly-once và thứ tự](/posts/kafka-dual-write-exactly-once-va-thu-tu); xuyên nhiều service cần saga ([distributed transaction](/posts/distributed-transaction-saga-2pc-outbox)).
:::

::::deep[Outbox, distributed monolith và publish giữa transaction]
| Lợi ích | Cái giá |
| --- | --- |
| Bất đồng bộ, API nhanh hơn | **Độ phức tạp**: thêm một hệ thống, thêm luồng lỗi |
| Decoupling, cô lập lỗi | **Latency** đầu-cuối tăng, kết quả không có ngay |
| Mở rộng bằng fan-out và consumer group | **Chi phí vận hành**: cluster, monitoring, nâng cấp, bảo mật |
| Dàn đều tải, bảo vệ database | **Chi phí** hạ tầng và đào tạo |

Không có transaction chung giữa DB và broker. Publish trước rồi rollback nghĩa là các service khác biết một đơn hàng không tồn tại. Relay của outbox là poller, hoặc CDC đọc binlog/WAL; nó giao at-least-once nên consumer vẫn phải idempotent. Bài dual write giải thích vì sao emit trước hay bọc transaction đều hỏng. Outbox chỉ sửa dual write trong một service. Poison message là message lỗi xử lý mãi không xong; DLQ là hàng chờ riêng cho message lỗi. Hầu hết broker giao at-least-once (ít nhất một lần).

:::pitfall[Distributed monolith qua message bus]{level=senior}
Service A publish command rồi **chờ** service B trả lời qua một topic khác, B lại chờ C. Hệ thống đó vẫn gắn chặt như gọi HTTP, chỉ là chậm hơn và khó debug hơn.

Dấu hiệu: deploy một service phải deploy kèm service khác, một topic chết thì cả hệ thống đứng, message đầy những field chỉ một consumer hiểu.

Broker không tự tạo ra decoupling; ranh giới service đúng và message mô tả **sự việc nghiệp vụ** mới tạo ra decoupling. Bài 4 trong cụm phân tích một ví dụ request-reply qua Kafka như vậy.
:::

Lỗi ngược lại cũng hay gặp: nhét lời gọi publish hay HTTP vào **giữa** `@Transactional` để "cho chắc". Transaction đứng chờ mạng trong khi vẫn giữ lock. Cách nhận ra loại transaction treo giữa chừng này (`idle in transaction`, `Sleep` trong processlist) và cách sửa có ở [Transaction gây hại](/posts/transaction-gay-hai-va-cach-tim).
::::

## 7. Event khác response thế nào

**Ý chính:** response trả lời một bên và đổi theo thời gian; event là sự việc đã xảy ra, bất biến, phát lại được, cho nhiều bên.

| | Response | Event |
| --- | --- | --- |
| Gửi cho | Một client | Ai quan tâm |
| Nội dung | Đổi theo thời gian | **Bất biến** |
| Giao tiếp | Đồng bộ | Bất đồng bộ |

"Số dư là 1.200.000" là response; "09:15 ngày 18/11 tài khoản 42 nạp 200.000" là event, đúng mãi mãi, nên lưu lâu và **phát lại** được để dựng lại trạng thái.

**Event khác command:** event ("OrderPlaced") ở thì quá khứ, không quan tâm ai xử lý; command ("ReserveStock") ra lệnh cho một bên, mong có kết quả. Command trong topic event chung là dấu hiệu cần xem lại.

::::deep[Event streaming, các thành phần của Kafka và share group ở Kafka 4.x]
| | Response | Event |
| --- | --- | --- |
| Gửi cho ai | Đúng một client đã gửi request | Bất kỳ ai quan tâm, bên gửi không biết là ai |
| Nội dung | Có thể khác nhau theo thời gian (số dư hiện tại) | **Bất biến**: một sự việc đã xảy ra, không sửa được |
| Giá trị | Cho một bên | Một sự thật nghiệp vụ có giá trị cho nhiều service |
| Giao tiếp | Đồng bộ | Bất đồng bộ |

Phát lại event còn dùng để xử lý lại khi sửa lỗi. Bài 4 trong cụm cần phân biệt event và command. Anti-pattern hay gặp khi lẫn hai khái niệm: dùng broker như lời gọi đồng bộ, gửi command rồi giữ request HTTP chờ reply.

Kafka tự mô tả là **distributed event streaming platform**, không chỉ là message broker. Một nền tảng **event streaming** phải giải ba việc: đưa event vào/ra, **lưu** event bền vững theo retention, và giữ **thứ tự**.

*Streaming* (vận chuyển luồng event) khác *stream processing* (tính toán trên luồng, như Kafka Streams hay Flink).

Kafka do LinkedIn làm ra, mở mã nguồn năm 2011. Ngoài lõi lưu trữ còn có Kafka Connect (tích hợp dữ liệu), Kafka Streams/ksqlDB (xử lý luồng) và năm nhóm API: Producer, Consumer, Streams, Connect, Admin.

:::til[Kafka 4.x có "share group": tiêu thụ kiểu queue trên topic Kafka]{level=senior}
Consumer group truyền thống gán mỗi partition cho đúng một consumer, nên số consumer song song bị giới hạn bởi số partition và không có ack từng message.

KIP-932 "Queues for Kafka" thêm **share group**: nhiều consumer cùng đọc một partition, mỗi record được ack, release hoặc reject riêng, có đếm số lần giao lại. Tính năng này early access ở Kafka 4.0 và preview ở 4.1; trước khi dùng cho production cần kiểm tra trạng thái ở phiên bản đang chạy.
:::
::::

## 8. Chọn message broker theo thứ tự nào

**Ý chính:** lọc theo delivery guarantee và chức năng trước, rồi mới đo hiệu năng trên workload của mình.

| # | Tiêu chí | Xét gì |
| --- | --- | --- |
| 1 | **Delivery guarantee** | at-most-once (có thể mất), at-least-once (có thể trùng), exactly-once (phạm vi hẹp) |
| 2 | **Chức năng** | Routing, delay, priority, replay, thứ tự, retention, multi-tenancy, transaction |
| 3 | **Hiệu năng** | Throughput, latency, đo **với workload của mình** |
| 4 | **Mở rộng** | Thêm node, partition, giới hạn số topic/queue |
| 5 | **Hệ sinh thái** | Client, connector, monitoring, dịch vụ managed, người vận hành |

:::tradeoff[Vì sao delivery guarantee và chức năng đứng trước hiệu năng]{level=mid}
Hiệu năng mua thêm được (node, partition, tuning); đảm bảo giao nhận và chức năng là thuộc tính kiến trúc. Redis Pub/Sub cực nhanh nhưng consumer offline là mất message, không dùng cho thanh toán. Ngược lại, log 1 triệu event/giây chấp nhận mất vài event nhưng không chấp nhận broker chỉ chịu 20.000/giây.
:::

| Broker | Delivery guarantee | Điểm mạnh | Hợp với |
| --- | --- | --- | --- |
| Bảng database | exactly-once trong transaction | Nhất quán với dữ liệu nghiệp vụ, không thêm hạ tầng | Job nội bộ, outbox, tải vừa phải |
| Redis Streams | at-least-once | Latency thấp, đã có sẵn | Queue nhẹ, dữ liệu ngắn hạn |
| RabbitMQ | at-least-once | Routing, delay, priority, RPC | Task queue, workflow nghiệp vụ |
| NATS (JetStream) | at-most-once (core) / at-least-once | Nhẹ, latency thấp, subject routing | Giao tiếp service, edge/IoT |
| Pulsar | at-least-once, có transaction | Multi-tenancy, queue + stream, geo | Nền tảng nhiều tenant |
| Kafka | at-least-once, exactly-once trong Kafka | Throughput, retention, replay, hệ sinh thái | Event streaming, pipeline dữ liệu, CDC |

### 8.1. Database làm queue

Producer `INSERT` dòng `NEW`, worker chuyển `IN_PROCESSING`, xong thì `DONE`. Được: không thêm hệ thống, ghi nghiệp vụ và job **cùng transaction** nên không dual write (ý tưởng của outbox). Mất: DB thành nút cổ chai, tự lo retry/backoff, thiếu fan-out, retention, consumer group.

Hai worker cùng `SELECT ... WHERE status = 'NEW' LIMIT 1` lấy trùng đơn: dùng `FOR UPDATE SKIP LOCKED` (PostgreSQL 9.5+, MySQL 8.0+), xử lý **sau** commit.

::::deep[Case study hàng đợi pha chế: bảng order_queue, SKIP LOCKED và lease]
Xử lý lỗi tự làm gồm cả trường hợp worker chết giữa chừng. `SKIP LOCKED` để database khoá dòng và **bỏ qua dòng đã bị khoá**; việc xử lý sau commit nên không giữ lock.

Một bài báo hội thảo (IEOM 2021) mô tả hệ thống gọi đồ uống kiểu Starbucks dùng một bảng làm queue, mỗi đơn là một dòng có `order_no`, `status`, `updated_at`:

| order_no | status | updated_at |
| --- | --- | --- |
| 34 | DONE | 12:11:00 |
| 35 | IN_PROCESSING | 12:11:02 |
| 36 | IN_PROCESSING | 12:11:03 |
| 37 | NEW | 12:11:08 |

Ở quy mô một cửa hàng, một bảng là lựa chọn đúng: không thêm hệ thống, màn hình báo đơn chỉ cần `SELECT`. Nhưng hai worker cùng `SELECT ... LIMIT 1` sẽ lấy trùng đơn 37.

Bảng và câu lấy việc của mình, đã chạy trên PostgreSQL 16 với hai worker song song: worker 1 nhận đơn 1–5, worker 2 nhận đơn 6–10, không trùng.

```sql
CREATE TABLE order_queue (
  id           bigserial PRIMARY KEY,
  order_no     bigint      NOT NULL UNIQUE,      -- chống tạo trùng đơn
  payload      jsonb       NOT NULL,
  status       text        NOT NULL DEFAULT 'NEW',
  attempts     int         NOT NULL DEFAULT 0,
  available_at timestamptz NOT NULL DEFAULT now(), -- dùng cho retry có backoff
  locked_until timestamptz,                       -- lease: quá hạn thì coi như worker đã chết
  updated_at   timestamptz NOT NULL DEFAULT now()
);
-- partial index: chỉ index các dòng còn chờ, nhỏ và nóng
CREATE INDEX order_queue_ready ON order_queue (available_at, id) WHERE status = 'NEW';

-- Worker lấy tối đa 5 việc, không đụng việc worker khác đang giữ
WITH next AS (
  SELECT id FROM order_queue
  WHERE status = 'NEW' AND available_at <= now()
  ORDER BY id
  LIMIT 5
  FOR UPDATE SKIP LOCKED
)
UPDATE order_queue q
SET status = 'IN_PROCESSING', attempts = q.attempts + 1,
    locked_until = now() + interval '5 minutes', updated_at = now()
FROM next
WHERE q.id = next.id
RETURNING q.order_no, q.payload;
```

Câu `UPDATE` chạy trong transaction ngắn và commit ngay; việc pha chế (hoặc gọi API bên ngoài) xảy ra **sau** commit. Một job dọn dẹp định kỳ trả các việc quá hạn lease về hàng chờ:

```sql
UPDATE order_queue
SET status = 'NEW', available_at = now() + (attempts * interval '30 seconds'), updated_at = now()
WHERE status = 'IN_PROCESSING' AND locked_until < now() AND attempts < 5;
-- attempts >= 5: chuyển sang 'FAILED' để người xem xét (dead letter)
```

:::pitfall[Giữ transaction mở trong lúc xử lý job làm hỏng queue dạng bảng]{level=senior}
Nếu worker `SELECT ... FOR UPDATE SKIP LOCKED`, gọi API bên ngoài mất 30 giây rồi mới `UPDATE ... 'DONE'` và commit, thì mỗi worker giữ một transaction và một connection suốt thời gian đó. Pool cạn nhanh. Ở PostgreSQL, transaction dài còn ngăn VACUUM dọn dead tuple, nên bảng queue (vốn bị update liên tục) phình to và chậm dần.

Cách đúng: transaction 1 đánh dấu `IN_PROCESSING` kèm `locked_until` rồi commit; xử lý ngoài transaction; transaction 2 đánh dấu `DONE`. Worker chết giữa chừng thì lease hết hạn và job được trả lại.
:::
::::

### 8.2. Redis

Được: thường có sẵn làm cache, latency dưới ms, API đơn giản. Mất: độ bền phụ thuộc RDB/AOF, failover có thể mất ghi gần nhất, RAM đắt. **List** và **Pub/Sub** là at-most-once; **Streams** at-least-once, gần Kafka nhất.

:::pitfall[Redis Pub/Sub không phải message queue]{level=mid}
Chỉ subscriber **đang kết nối** lúc publish mới nhận; restart hay deploy là mất hẳn. Hợp với invalidate cache cục bộ, cập nhật realtime UI; cần at-least-once thì dùng Streams với `XACK`.
:::

::::deep[Ba cơ chế của Redis: List, Pub/Sub và Streams]
Failover có thể mất ghi gần nhất vì replication bất đồng bộ; Redis cũng thiếu tính năng broker. Streams dùng consumer group. Pub/Sub mất message thì không log, không retry; mạng chập chờn chỉ vài giây cũng đủ. Vẫn phải bật AOF nếu không chấp nhận mất dữ liệu khi Redis restart.

| Cơ chế | Đảm bảo | Ghi chú |
| --- | --- | --- |
| **List** (`LPUSH` + `BRPOP`) | at-most-once | Worker lấy ra rồi crash là mất. Mẫu "reliable queue" với `LMOVE`/`BLMOVE` sang một list đang xử lý rồi xoá khi xong cho at-least-once, nhưng phải tự dọn list đang xử lý. |
| **Pub/Sub** | at-most-once | Fire-and-forget: subscriber không online lúc publish thì không bao giờ nhận. Không lưu gì. |
| **Streams** (`XADD`, `XREADGROUP`, `XACK`) | at-least-once | Có consumer group, danh sách message chưa ack (PEL), `XAUTOCLAIM` để lấy lại message của consumer đã chết. Gần nhất với Kafka trong Redis. |

Khi nào chọn list, stream hay hẳn một broker cho một việc cụ thể: xem [Redis: chọn cấu trúc dữ liệu cho bài toán thật](/posts/redis-cau-truc-du-lieu-thuc-te). Bài đó có thêm pattern reliable queue và hàng đợi trễ bằng ZSET (cùng lỗi đọc-rồi-xoá làm xử lý trùng).
::::

### 8.3. RabbitMQ

Được: routing qua exchange, delay, priority, request-reply. Mất: xoá khi ack nên không replay, throughput trung bình.

### 8.4. NATS

Được: hiệu năng thô, routing theo subject (`orders.*`), một binary nhỏ. Mất: **core NATS** at-most-once, queue group mất thứ tự.

### 8.5. Pulsar

Được: broker không trạng thái tách khỏi BookKeeper, có cả queue lẫn stream, multi-tenancy. Mất: vận hành nặng, hệ sinh thái nhỏ hơn.

### 8.6. Kafka

Được: throughput rất cao, replay theo offset, nhiều group độc lập, hệ sinh thái lớn nhất. Mất: không có routing phức tạp, delay, priority; song song giới hạn bởi số partition.

:::pitfall[Benchmark của người khác không trả lời được câu hỏi của bạn]{level=mid}
Vendor chọn kích thước message, partition, `acks`, fsync, phần cứng có lợi cho mình. Tự đo: message thật, đúng mức đảm bảo (`acks=all`, replication 3), p99 chứ không chỉ trung bình, chạy đủ lâu và có lúc một node chết.
:::

::::deep[Chi tiết từng broker]
- **RabbitMQ**: exchange direct, topic, fanout, headers; at-least-once với publisher confirm và consumer ack; delay qua plugin; request-reply bằng `reply_to` + `correlation_id`. Tốn tài nguyên khi queue dài. So với Kafka và cách đẩy realtime xuống client: [Giao tiếp trong system design, phần 2](/posts/giao-tiep-realtime-va-message-broker).
- **NATS**: queue group chia ngẫu nhiên. Từ 2.2 (2021), **JetStream** thêm lưu bền, replication, ack, replay, at-least-once.
- **Pulsar**: thêm broker không phải chuyển dữ liệu; có geo-replication; vận hành gồm broker + BookKeeper + metadata store.
- **Kafka**: log phân tán, message append vào partition, giữ theo retention, không xoá khi đọc; mỗi consumer group tự giữ offset. Latency không thấp nhất. Ví dụ: Kafka làm đường vào cho 333K heartbeat/s, mỗi worker giữ timer theo partition.
- **RabbitMQ**: latency thấp, client cho mọi ngôn ngữ (AMQP), hệ sinh thái streaming nhỏ. Từ 3.9 (2021) có **RabbitMQ Streams**, queue dạng log không xoá khi đọc, đọc lại theo offset; "không replay" chỉ đúng với classic/quorum queue. RabbitMQ 4.0 bỏ classic mirrored queue; cần replication thì dùng **quorum queue** (Raft).
- **NATS**: ít việc vận hành. JetStream có thêm dedupe theo message id. "Nhanh hơn Kafka" thường là so core NATS (không ghi đĩa) với Kafka (log có replication), không công bằng.
- **Pulsar**: mô hình topic/partition; queue qua shared subscription, ack từng message; có tiered storage. Hay bị đánh giá hiệu năng "kém Kafka"; điểm này còn tranh cãi và phụ thuộc người làm benchmark. Kafka cũng đã có tiered storage (KIP-405, GA từ 3.9).
- **Kafka**: retention theo ngày, tuần, hoặc mãi mãi với log compaction; offset là vị trí đã đọc tới. Phổ biến nhưng **không phải giải pháp cho mọi bài toán**. Giữ thứ tự trong partition; hệ sinh thái gồm Connect, Streams, Schema Registry, nhiều dịch vụ managed. Vận hành cluster không đơn giản (dù KRaft từ Kafka 4.0 đã bỏ ZooKeeper).
- **Benchmark**: "NATS nhanh hơn Kafka" hay "Pulsar chậm hơn Kafka" đều có thể đúng hoặc sai tuỳ cách đo. Chạy đủ lâu để vượt qua page cache.
::::

## Bài tập

### Bài 1: Chọn broker cho ba hệ thống

Chọn broker và giải thích theo thứ tự delivery guarantee → chức năng → hiệu năng → mở rộng → hệ sinh thái:

- (a) Một shop nhỏ, một service Spring Boot + PostgreSQL, cần gửi email sau khi đặt hàng, khoảng 2.000 đơn/ngày.
- (b) Hệ thống tracking hành vi người dùng, 200.000 event/giây, nhiều team cùng dùng, cần đọc lại 7 ngày.
- (c) Hệ thống xử lý tác vụ nền có độ ưu tiên (VIP xử lý trước) và hẹn giờ chạy sau 15 phút.

::::deep[Lời giải Bài 1: bảng database, Kafka, RabbitMQ]
- (a) **Bảng database làm queue** (hoặc outbox + `SKIP LOCKED`). Cần at-least-once và nhất quán với đơn hàng: ghi đơn và job email trong cùng transaction là đảm bảo tốt nhất có thể. 2.000 đơn/ngày là quá nhỏ để biện minh cho một cluster broker. Email gửi lại hai lần thì chịu được, nhưng vẫn nên lưu `email_sent_at` để tránh.
- (b) **Kafka**. Throughput cao, retention 7 ngày để replay, nhiều team là nhiều consumer group độc lập, hệ sinh thái Connect để đẩy vào warehouse. Delivery: at-least-once là đủ, có thể nới `acks=1` nếu chấp nhận mất rất ít.
- (c) **RabbitMQ**. Có priority queue và delay message (plugin delayed message exchange hoặc TTL + dead letter exchange), ack từng message, routing theo loại tác vụ. Kafka không có priority và delay sẵn; làm giả bằng nhiều topic và consumer tự chờ là phức tạp không cần thiết.
::::

## Ghi nhớ

- [ ] Kể được bốn bài toán của request-response và lợi ích broker mang lại.
- [ ] Giải thích vì sao `save()` rồi `send()` có thể lệch, và outbox sửa thế nào.
- [ ] Phân biệt event, command và response bằng một ví dụ.
- [ ] Nói được thứ tự năm tiêu chí chọn broker, vì sao hiệu năng không đứng đầu.
- [ ] Biết khi nào bảng database với `SKIP LOCKED` là đủ, khi nào phải chuyển sang broker.
- [ ] Nhớ Redis Pub/Sub mất message khi consumer offline.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| message broker | /ˈmesɪdʒ ˈbrəʊkə/ | phần mềm trung gian chuyển message | "We put a message broker between the order service and its downstream consumers." |
| decoupling | /diːˈkʌplɪŋ/ | tách sự phụ thuộc | "Decoupling means a consumer outage doesn't take the producer down." |
| fan-out | /ˈfæn aʊt/ | một message tới nhiều bên nhận | "Pub/sub gives us fan-out without touching the publisher." |
| load levelling | /ləʊd ˈlevəlɪŋ/ | dàn đều tải | "The queue acts as a buffer for load levelling during traffic spikes." |
| consumer lag | /kənˈsjuːmə læɡ/ | độ trễ của consumer so với message mới nhất | "We alert when consumer lag exceeds five minutes." |
| at-least-once | /ət liːst wʌns/ | giao ít nhất một lần, có thể trùng | "With at-least-once delivery, consumers must be idempotent." |
| dual write | /ˈdjuːəl raɪt/ | ghi vào hai hệ thống không cùng transaction | "Saving and then publishing is a dual write that can diverge." |
| transactional outbox | /trænˈzækʃənl ˈaʊtbɒks/ | bảng outbox ghi cùng transaction | "The transactional outbox makes the event commit atomically with the order." |
| dead letter queue | /ded ˈletə kjuː/ | hàng chờ cho message lỗi | "Poison messages go to a dead letter queue after five retries." |
| eventual consistency | /ɪˈventʃuəl kənˈsɪstənsi/ | nhất quán sau một khoảng thời gian | "The inventory view is eventually consistent, usually within a second." |
