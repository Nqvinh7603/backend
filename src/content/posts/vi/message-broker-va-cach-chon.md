---
title: "Message broker: 4 bài toán của request-response và cách chọn broker"
description: "Vì sao cần message broker: bốn bài toán mà gọi đồng bộ không giải được (gửi nhiều nơi, phụ thuộc lẫn nhau, thêm consumer mới, traffic tăng đột biến), cái giá phải trả, event khác response thế nào, và cách chọn giữa database-as-queue, Redis, RabbitMQ, NATS, Pulsar và Kafka."
date: 2026-11-18
area: system-design
level: mid
kind: concept
series: backend-advanced
tags: [message-broker, async-messaging, pub-sub, load-leveling, skip-locked, rabbitmq]
---

> Cụm bài **Kafka và message broker**: **1. Message broker: 4 bài toán của request-response và cách chọn broker** · [2. Vì sao Kafka nhanh và bền: log, zero-copy, batching, replication](/posts/kafka-vi-sao-nhanh-va-ben) · [3. Cấu hình Kafka theo mục tiêu: throughput, latency, durability, availability](/posts/cau-hinh-kafka-theo-muc-tieu) · [4. Case study: gọi fraud-check đồng bộ qua Kafka và Redis — nên hay không?](/posts/kafka-request-reply-case-study) · [5. Ôn CCDAK: 40 câu hỏi Kafka đáng nhớ](/posts/on-thi-ccdak)

Hầu hết backend bắt đầu bằng HTTP: service A gọi service B, chờ trả lời, rồi làm tiếp. Mô hình đó đơn giản và đủ dùng rất lâu, cho tới khi một đơn hàng phải báo cho năm hệ thống, một service chết kéo theo cả chuỗi, hoặc một đợt khuyến mãi làm database sập. Message broker sinh ra để giải những bài toán đó, nhưng nó cũng mang theo độ phức tạp, độ trễ và chi phí vận hành.

Bài này đi qua bốn bài toán của request-response, cái giá của broker, event khác response thế nào, và cách chọn broker theo thứ tự: **delivery guarantee → chức năng → hiệu năng → mở rộng → hệ sinh thái**.

Nên đọc trước: [Web và REST API](/posts/web-va-rest-api) (mô hình request-response) và phần `SKIP LOCKED` trong [Transaction, isolation level và locking](/posts/transaction-isolation-locking).

## 1. Request-response: đồng bộ, chặn và gắn chặt

Trong request-response, bên gọi gửi request rồi **đứng chờ** response. Ba đặc điểm đi kèm:

- **Đồng bộ (synchronous)**: kết quả phải có ngay trong lúc gọi.
- **Chặn (blocking)**: thread của bên gọi bị giữ suốt thời gian chờ, kể cả khi chờ mạng.
- **Gắn chặt (coupling)**: bên gọi phải biết địa chỉ, API, và phải sống cùng lúc với bên được gọi.

So sánh đồng bộ và bất đồng bộ:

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

Thời gian của luồng đồng bộ là **tổng** thời gian các lần gọi; xác suất thành công là **tích** xác suất thành công của từng service. Ba service 99,9% thì chuỗi còn khoảng 99,7%. Khi một mắt xích là bên thứ ba ngoài tầm kiểm soát (cổng thanh toán, nhà mạng SMS), timeout, retry và circuit breaker là lớp phòng thủ tối thiểu cho lời gọi đồng bộ; xem [bài timeout, retry và circuit breaker](/posts/timeout-retry-va-circuit-breaker).

## 2. Bài toán 01: gửi cùng một thông điệp tới nhiều service

**Bối cảnh.** Khi một đơn hàng được tạo, service Order phải báo cho Inventory, Notification và Analytics. Với request-response, Order gọi ba lần, chờ ba lần, và phải xử lý ba kiểu lỗi.

**Giải pháp.** Order gửi **một lần** tới broker. Broker chuyển thông điệp tới B, C, D bằng cơ chế **push** (broker đẩy tới consumer, như RabbitMQ) hoặc **pull** (consumer tự kéo về, như Kafka).

**Lợi ích 1: giao tiếp bất đồng bộ.** Order không chờ ai trả lời. Latency của API tạo đơn chỉ còn là thời gian ghi vào broker (vài ms), không phụ thuộc service chậm nhất phía sau.

## 3. Bài toán 02: phải biết nhau, và chết theo nhau

**Bối cảnh.** A phải biết địa chỉ của B, C, D. Khi B lỗi hoặc chậm, A lỗi theo: thread của A bị giữ, connection pool cạn, timeout lan ngược lên client. Đây là **cascading failure**.

**Giải pháp.** Tách vai trò:

- **Producer** chỉ publish message vào một **topic** (hoặc exchange/queue tuỳ broker).
- **Consumer** subscribe topic và xử lý message.
- Cả hai chỉ cần biết địa chỉ broker, không biết nhau.

**Lợi ích 2: decoupling và cô lập lỗi.** Consumer chết thì message nằm chờ trong broker, producer không biết và không bị ảnh hưởng. Producer chết thì consumer chỉ đơn giản là không có việc. Khi consumer sống lại, nó đọc tiếp từ chỗ dừng.

:::pitfall[Decoupling về địa chỉ không phải decoupling về dữ liệu]{level=senior}
Producer và consumer không gọi nhau, nhưng vẫn dùng chung **định dạng message**. Đổi tên một field hay đổi kiểu `amount` từ số nguyên sang chuỗi sẽ làm vỡ mọi consumer, và lỗi chỉ lộ ra khi message đã nằm trong topic. Cần coi schema message là một API: versioning, chỉ thay đổi tương thích (thêm field có default), và dùng schema registry (Avro, Protobuf, JSON Schema) để chặn thay đổi phá vỡ ngay từ producer.
:::

## 4. Bài toán 03: thêm service mới mà không sửa service cũ

**Bối cảnh.** Team mới làm tính năng điểm thưởng (service E) cần biết mỗi đơn hàng. Với request-response, team Order phải thêm một lời gọi nữa, deploy lại, và chịu thêm một điểm lỗi. Muốn cân tải giữa nhiều instance của E thì A phải tự làm load balancing, việc không thuộc về A.

**Giải pháp: pub/sub và fan-out.** A publish event vào topic X. Ai cần thì subscribe X. Thêm E chỉ là thêm một consumer mới; luồng cũ không đổi một dòng code.

```mermaid
flowchart LR
  A[Order service] -->|publish OrderCreated| X[(Topic orders)]
  X --> B[Inventory]
  X --> C[Notification]
  X --> D[Analytics]
  X -.->|subscribe mới, không sửa A| E[Loyalty]
```

**Lợi ích 3: khả năng mở rộng.** Mỗi nhóm consumer nhận đủ mọi message (fan-out), và bên trong một nhóm, broker chia message cho các instance (load balancing). Trong Kafka đó là **consumer group**: mỗi partition chỉ giao cho một consumer trong group. Trong RabbitMQ là nhiều consumer cùng đọc một queue (competing consumers), còn fan-out dùng exchange gắn nhiều queue.

:::tradeoff[Pub/sub fan-out hay gọi trực tiếp cho từng service]{level=mid}
- **Gọi trực tiếp (HTTP/gRPC)**: dễ hiểu, dễ debug, có kết quả ngay, lỗi trả về cho người gọi. Nhưng bên gọi phải biết mọi bên nhận, latency cộng dồn, và mỗi bên nhận mới là một lần sửa code bên gọi.
- **Pub/sub**: thêm consumer không cần sửa producer, consumer chậm hay chết không kéo producer theo. Nhưng không ai "trả lời", luồng nghiệp vụ trải qua nhiều service nên khó theo dõi, và dữ liệu giữa các service chỉ nhất quán sau một khoảng (eventual consistency).
- Chọn gọi trực tiếp khi bên gọi **cần kết quả để đi tiếp** (kiểm tra tồn kho trước khi nhận đơn). Chọn pub/sub khi bên gọi chỉ **thông báo một sự việc đã xảy ra** và không quan tâm ai làm gì với nó.
:::

## 5. Bài toán 04: traffic tăng đột biến làm sập database

**Bối cảnh.** Thiết bị IoT hoặc sự kiện hành vi người dùng (click, view) được ghi thẳng vào database. Bình thường 2.000 ghi/giây, giờ cao điểm hay khi một chiến dịch marketing chạy thì lên 30.000 ghi/giây. Database chỉ chịu được khoảng 8.000, connection pool cạn, rồi sập, kéo theo cả các tính năng không liên quan dùng chung database.

**Hai cách giải:**

1. **Rate limiting**: từ chối bớt request khi vượt ngưỡng. Bảo vệ được database nhưng **mất dữ liệu** hoặc bắt client retry.
2. **Message queue làm bộ đệm (load levelling)**: thiết bị ghi vào queue, một nhóm worker đọc ra và ghi vào database với tốc độ database chịu được.

```mermaid
flowchart LR
  D1[Thiết bị IoT] --> Q[(Queue / topic)]
  D2[App mobile] --> Q
  D3[Web tracking] --> Q
  Q -->|đọc theo tốc độ ổn định, ghi theo batch| W[Workers]
  W --> DB[(Database)]
```

**Lợi ích 4: độ tin cậy.** Queue hấp thụ đỉnh, worker xả dần. Database thấy một đường tải phẳng thay vì một cái gai. Worker còn ghi theo batch (500 dòng một `INSERT`), rẻ hơn nhiều so với 500 lần ghi lẻ.

:::tradeoff[Rate limiting hay queue làm bộ đệm khi traffic vượt sức chịu]{level=mid}
- **Rate limiting** phù hợp khi dữ liệu thừa có thể bỏ (request đọc, API công khai bị lạm dụng) hoặc khi client cần biết ngay là bị từ chối (HTTP 429). Đơn giản, không tốn hạ tầng mới, nhưng làm mất hoặc trì hoãn request.
- **Queue** phù hợp khi dữ liệu phải được giữ lại và chấp nhận xử lý trễ (event tracking, IoT, log, email). Không mất dữ liệu, nhưng thêm broker phải vận hành, kết quả bị trễ, và queue phải đủ dung lượng cho cả đợt đỉnh.
- Thường kết hợp cả hai. Tính dung lượng: đỉnh 30.000/giây kéo dài 10 phút, worker xả 8.000/giây, thì queue phải chứa khoảng (30.000 − 8.000) × 600 ≈ 13 triệu message và cần thêm khoảng 27 phút để xả hết.
:::

## 6. Message broker: định nghĩa, lợi ích và cái giá

**Message broker** là một thành phần phần mềm đứng giữa, nhận message từ bên gửi và chuyển tới bên nhận, giúp các service và hệ thống trao đổi dữ liệu mà không gọi trực tiếp nhau.

| Lợi ích | Cái giá |
| --- | --- |
| Bất đồng bộ, API nhanh hơn | **Độ phức tạp**: thêm một hệ thống, thêm luồng lỗi |
| Decoupling, cô lập lỗi | **Latency** đầu-cuối tăng, kết quả không có ngay |
| Mở rộng bằng fan-out và consumer group | **Chi phí vận hành**: cluster, monitoring, nâng cấp, bảo mật |
| Làm phẳng tải, bảo vệ database | **Chi phí** hạ tầng và đào tạo |

Khi vận hành thật còn thêm: **eventual consistency** giữa các service; **message trùng** vì hầu hết broker giao at-least-once (consumer phải idempotent); **thứ tự** chỉ được giữ trong một partition hoặc một queue có một consumer; **debug khó** nên cần correlation id và distributed tracing; và **poison message** cần dead letter queue (DLQ).

:::pitfall[Distributed monolith qua message bus]{level=senior}
Một hệ thống mà service A publish command rồi **chờ** service B trả lời qua một topic khác, B lại chờ C, thì vẫn gắn chặt như gọi HTTP, chỉ là chậm hơn và khó debug hơn. Dấu hiệu: deploy một service phải deploy kèm service khác, một topic chết thì cả hệ thống đứng, message đầy những field chỉ một consumer hiểu. Broker không tự tạo ra decoupling; ranh giới service đúng và message mô tả **sự việc nghiệp vụ** mới tạo ra decoupling. Bài 4 trong cụm phân tích một ví dụ request-reply qua Kafka như vậy.
:::

:::pitfall[Ghi database rồi publish message là dual write, có thể lệch nhau]{level=senior}
`orderRepository.save(order); kafkaTemplate.send("orders", event);` có hai điểm lỗi: commit DB thành công nhưng publish lỗi thì các service khác không bao giờ biết đơn hàng tồn tại; publish trước rồi transaction DB rollback thì các service khác biết một đơn hàng không tồn tại. Không có transaction chung giữa database và broker. Cách chuẩn là **transactional outbox**: ghi event vào bảng `outbox` trong cùng transaction với dữ liệu nghiệp vụ, rồi một relay (poller hoặc CDC như Debezium đọc binlog/WAL) đẩy sang broker. Consumer vẫn phải idempotent vì relay giao at-least-once.
:::

## 7. Event khác response thế nào

Kafka tự mô tả là **distributed event streaming platform**, không chỉ là message broker. Muốn hiểu vì sao, phải tách rõ hai khái niệm:

| | Response | Event |
| --- | --- | --- |
| Gửi cho ai | Đúng một client đã gửi request | Bất kỳ ai quan tâm, bên gửi không biết là ai |
| Nội dung | Có thể khác nhau theo thời gian (số dư hiện tại) | **Bất biến**: một sự việc đã xảy ra, không sửa được |
| Giá trị | Cho một bên | Một sự thật nghiệp vụ có giá trị cho nhiều service |
| Giao tiếp | Đồng bộ | Bất đồng bộ |

"Số dư là 1.200.000" là response, hỏi lúc khác ra số khác; "09:15 ngày 18/11 tài khoản 42 nạp 200.000" là event, đúng mãi mãi. Vì bất biến nên event có thể lưu lâu và **phát lại** để dựng lại trạng thái hoặc xử lý lại khi sửa lỗi.

Thêm một phân biệt nữa mà bài 4 cần: **event** ("OrderPlaced", thì quá khứ, bên gửi không quan tâm ai xử lý) khác **command** ("ReserveStock", mệnh lệnh, gửi cho một bên cụ thể, mong có kết quả). Đặt command vào một topic event chung là một dấu hiệu thiết kế cần xem lại.

Một anti-pattern hay gặp khi lẫn hai khái niệm này là dùng broker như một lời gọi đồng bộ: gửi command rồi giữ request HTTP chờ reply. Bài [Case study: gọi fraud-check đồng bộ qua Kafka và Redis](/posts/kafka-request-reply-case-study) review một thiết kế như vậy (thread servlet chờ tới 5 phút, timeout biến thành HTTP 200 rỗng, command và event chung topic), rồi so sánh các phương án thay thế và kết luận khi nào request-reply qua Kafka còn chấp nhận được.

Một nền tảng **event streaming** phải giải ba việc: đưa event vào/ra, **lưu** event bền vững theo retention, và giữ **thứ tự**. *Streaming* (vận chuyển luồng event) khác *stream processing* (tính toán trên luồng, như Kafka Streams hay Flink). Kafka do LinkedIn làm ra, mở mã nguồn năm 2011; ngoài lõi lưu trữ còn có Kafka Connect (tích hợp dữ liệu), Kafka Streams/ksqlDB (xử lý luồng) và năm nhóm API: Producer, Consumer, Streams, Connect, Admin.

:::til[Kafka 4.x có "share group": tiêu thụ kiểu queue trên topic Kafka]{level=senior}
Consumer group truyền thống gán mỗi partition cho đúng một consumer, nên số consumer song song bị giới hạn bởi số partition và không có ack từng message. KIP-932 "Queues for Kafka" thêm **share group**: nhiều consumer cùng đọc một partition, mỗi record được ack, release hoặc reject riêng, có đếm số lần giao lại. Tính năng này early access ở Kafka 4.0 và preview ở 4.1; trước khi dùng cho production cần kiểm tra trạng thái ở phiên bản đang chạy.
:::

## 8. Chọn message broker theo thứ tự nào

Câu hỏi thường gặp khi chọn broker là "cái nào nhanh nhất?". Đó là cái bẫy: so hiệu năng trước. Thứ tự nên đánh giá:

1. **Delivery guarantee**: at-most-once (có thể mất), at-least-once (có thể trùng), exactly-once (thường chỉ trong phạm vi hẹp). Broker không đáp ứng được mức đảm bảo nghiệp vụ cần thì nhanh mấy cũng loại.
2. **Chức năng**: routing linh hoạt, delay message, priority, replay, giữ thứ tự, retention dài, multi-tenancy, transaction.
3. **Hiệu năng**: throughput và latency, đo **với workload của mình**.
4. **Khả năng mở rộng**: thêm node, thêm partition, giới hạn số topic/queue.
5. **Hệ sinh thái**: client cho ngôn ngữ của team, connector, công cụ monitoring, dịch vụ managed, người biết vận hành.

:::tradeoff[Vì sao delivery guarantee và chức năng đứng trước hiệu năng]{level=mid}
Hiệu năng thường mua thêm được (thêm node, partition, tuning); đảm bảo giao nhận và chức năng là thuộc tính kiến trúc, không mua thêm được. Redis Pub/Sub cực nhanh nhưng consumer offline là mất message, nên không dùng được cho sự kiện thanh toán dù nhanh tới đâu. Ngược lại một hệ thống ghi log 1 triệu event/giây chấp nhận mất vài event nhưng không chấp nhận broker chỉ chịu 20.000/giây. Vì vậy: lọc theo đảm bảo và chức năng trước, rồi mới benchmark các ứng viên còn lại trên workload thật.
:::

### 8.1. Database làm queue

Dùng một bảng làm queue: producer `INSERT` một dòng `NEW`, worker lấy dòng, chuyển `IN_PROCESSING`, xử lý xong thì `DONE`.

- **Ưu điểm**: tận dụng hạ tầng sẵn có (không thêm hệ thống mới), và **nhất quán**: ghi dữ liệu nghiệp vụ và ghi job trong **cùng một transaction**, nên không có bài toán dual write. Đây chính là ý tưởng của outbox.
- **Nhược điểm**: database thành nút cổ chai, xử lý lỗi (worker chết giữa chừng, retry, backoff) phải tự làm, thiếu tính năng của broker (fan-out, retention, consumer group).

**Case study: hàng đợi pha chế dạng bảng.** Khoá học dẫn một bài báo hội thảo (IEOM 2021) mô tả hệ thống gọi đồ uống kiểu Starbucks dùng một bảng làm queue, mỗi đơn là một dòng có `order_no`, `status`, `updated_at`:

| order_no | status | updated_at |
| --- | --- | --- |
| 34 | DONE | 12:11:00 |
| 35 | IN_PROCESSING | 12:11:02 |
| 36 | IN_PROCESSING | 12:11:03 |
| 37 | NEW | 12:11:08 |

Ở quy mô một cửa hàng, một bảng là lựa chọn đúng: không thêm hệ thống, màn hình báo đơn chỉ cần `SELECT`. Vấn đề là khi nhiều worker cùng lấy việc: hai người cùng `SELECT ... WHERE status = 'NEW' LIMIT 1` sẽ lấy trùng đơn 37.

Cách đúng là để database khoá dòng và **bỏ qua dòng đã bị khoá** (`FOR UPDATE SKIP LOCKED`, có ở PostgreSQL 9.5+ và MySQL 8.0+). Bảng và câu lấy việc của mình (đã chạy trên PostgreSQL 16 với hai worker song song: worker 1 nhận đơn 1–5, worker 2 nhận đơn 6–10, không trùng):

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

Câu `UPDATE` chạy trong transaction ngắn và commit ngay; việc pha chế (hoặc gọi API bên ngoài) xảy ra **sau** commit, không giữ lock. Một job dọn dẹp định kỳ trả các việc quá hạn lease về hàng chờ:

```sql
UPDATE order_queue
SET status = 'NEW', available_at = now() + (attempts * interval '30 seconds'), updated_at = now()
WHERE status = 'IN_PROCESSING' AND locked_until < now() AND attempts < 5;
-- attempts >= 5: chuyển sang 'FAILED' để người xem xét (dead letter)
```

:::pitfall[Giữ transaction mở trong lúc xử lý job làm hỏng queue dạng bảng]{level=senior}
Nếu worker `SELECT ... FOR UPDATE SKIP LOCKED`, gọi API bên ngoài mất 30 giây rồi mới `UPDATE ... 'DONE'` và commit, thì mỗi worker giữ một transaction và một connection suốt thời gian đó. Pool cạn nhanh, và ở PostgreSQL transaction dài ngăn VACUUM dọn dead tuple, bảng queue (vốn bị update liên tục) phình to và chậm dần. Cách đúng: transaction 1 đánh dấu `IN_PROCESSING` kèm `locked_until` rồi commit; xử lý ngoài transaction; transaction 2 đánh dấu `DONE`. Worker chết giữa chừng thì lease hết hạn và job được trả lại.
:::

### 8.2. Redis

- **Ưu điểm**: thường đã có sẵn làm cache, latency rất thấp (dưới ms), API đơn giản.
- **Nhược điểm**: độ bền phụ thuộc persistence (RDB/AOF) và failover có thể mất ghi gần nhất (replication bất đồng bộ); RAM đắt; thiếu tính năng broker.

Redis có ba cơ chế dùng làm broker:

| Cơ chế | Đảm bảo | Ghi chú |
| --- | --- | --- |
| **List** (`LPUSH` + `BRPOP`) | at-most-once | Worker lấy ra rồi crash là mất. Mẫu "reliable queue" với `LMOVE`/`BLMOVE` sang một list đang xử lý rồi xoá khi xong cho at-least-once, nhưng phải tự dọn list đang xử lý. |
| **Pub/Sub** | at-most-once | Fire-and-forget: subscriber không online lúc publish thì không bao giờ nhận. Không lưu gì. |
| **Streams** (`XADD`, `XREADGROUP`, `XACK`) | at-least-once | Có consumer group, danh sách message chưa ack (PEL), `XAUTOCLAIM` để lấy lại message của consumer đã chết. Gần nhất với Kafka trong Redis. |

:::pitfall[Redis Pub/Sub không phải message queue]{level=mid}
Redis Pub/Sub chỉ chuyển message tới các subscriber **đang kết nối** đúng lúc publish. Service restart, deploy, hay mạng chập chờn vài giây là message trong khoảng đó mất hẳn, không có log, không có retry. Nó phù hợp cho thông báo mất cũng không sao (invalidate cache cục bộ, đẩy cập nhật realtime tới UI). Cần at-least-once trong Redis thì dùng Streams với consumer group và `XACK`, và vẫn phải cấu hình AOF nếu không chấp nhận mất dữ liệu khi Redis restart.
:::

### 8.3. RabbitMQ

- **Ưu điểm**: routing linh hoạt qua exchange (direct, topic, fanout, headers); at-least-once với publisher confirm và consumer ack; có delay message (plugin), priority queue, request-reply (`reply_to` + `correlation_id`); latency thấp; client cho mọi ngôn ngữ (AMQP).
- **Nhược điểm (theo slide)**: xoá message khi ack nên không replay; throughput trung bình; tốn tài nguyên khi queue dài; hệ sinh thái streaming nhỏ.
- **Cập nhật**: từ 3.9 (2021) có **RabbitMQ Streams**, queue dạng log không xoá khi đọc, đọc lại theo offset, nên "không replay" chỉ đúng với classic/quorum queue. RabbitMQ 4.0 bỏ classic mirrored queue; queue có replication thì dùng **quorum queue** (Raft).

### 8.4. NATS

- **Ưu điểm (theo slide)**: hiệu năng thô cao, routing theo subject (`orders.*`), một binary nhỏ, ít việc vận hành. **Nhược điểm**: queue group chia ngẫu nhiên nên mất thứ tự; at-most-once.
- **Cập nhật**: at-most-once chỉ đúng với **core NATS**. Từ 2.2 (2021), **JetStream** thêm lưu trữ bền, replication, ack, replay, at-least-once và dedupe theo message id. "Nhanh hơn Kafka" thường là so core NATS (không ghi đĩa) với Kafka (log có replication), không công bằng.

### 8.5. Pulsar

- Mô hình topic/partition giống Kafka nhưng tách broker không trạng thái khỏi lớp lưu trữ BookKeeper, nên thêm broker không phải chuyển dữ liệu. Có sẵn cả queue (shared subscription, ack từng message) lẫn streaming, multi-tenancy, geo-replication, tiered storage.
- **Nhược điểm**: vận hành nặng (broker + BookKeeper + metadata store), hệ sinh thái nhỏ hơn Kafka. Slide ghi hiệu năng "kém Kafka"; điểm này còn tranh cãi và phụ thuộc người làm benchmark. Kafka cũng đã có tiered storage (KIP-405, GA từ 3.9).

### 8.6. Kafka

Kafka là log phân tán: message được append vào partition, giữ theo retention (ngày, tuần, hoặc mãi mãi với log compaction) chứ không xoá khi đọc; mỗi consumer group tự giữ offset. Nhờ đó có throughput rất cao, replay, nhiều nhóm consumer độc lập, thứ tự trong partition, và hệ sinh thái lớn nhất (Connect, Streams, Schema Registry, nhiều dịch vụ managed). Đổi lại: latency không thấp nhất, không có routing phức tạp, delay message hay priority sẵn có; số consumer song song bị giới hạn bởi số partition; vận hành cluster không đơn giản (dù KRaft từ Kafka 4.0 đã bỏ ZooKeeper).

Kafka phổ biến nhưng **không phải viên đạn bạc**. Tóm tắt:

| Broker | Delivery guarantee | Điểm mạnh | Hợp với |
| --- | --- | --- | --- |
| Bảng database | exactly-once trong transaction | Nhất quán với dữ liệu nghiệp vụ, không thêm hạ tầng | Job nội bộ, outbox, tải vừa phải |
| Redis Streams | at-least-once | Latency thấp, đã có sẵn | Queue nhẹ, dữ liệu ngắn hạn |
| RabbitMQ | at-least-once | Routing, delay, priority, RPC | Task queue, workflow nghiệp vụ |
| NATS (JetStream) | at-most-once (core) / at-least-once | Nhẹ, latency thấp, subject routing | Giao tiếp service, edge/IoT |
| Pulsar | at-least-once, có transaction | Multi-tenancy, queue + stream, geo | Nền tảng nhiều tenant |
| Kafka | at-least-once, exactly-once trong Kafka | Throughput, retention, replay, hệ sinh thái | Event streaming, pipeline dữ liệu, CDC |

:::pitfall[Benchmark của người khác không trả lời được câu hỏi của bạn]{level=mid}
Benchmark do vendor công bố thường chọn kích thước message, số partition, mức `acks`, cấu hình fsync và phần cứng có lợi cho sản phẩm của họ. "NATS nhanh hơn Kafka" hay "Pulsar chậm hơn Kafka" đều có thể đúng hoặc sai tuỳ cách đo. Hãy viết benchmark của riêng mình: đúng kích thước message thật, đúng mức đảm bảo cần (ví dụ `acks=all`, replication 3), đo p99 latency chứ không chỉ throughput trung bình, chạy đủ lâu để vượt qua page cache và có cả lúc một node chết.
:::

## Bài tập

### Bài 1: Chọn broker cho ba hệ thống

Chọn broker và giải thích theo thứ tự delivery guarantee → chức năng → hiệu năng → mở rộng → hệ sinh thái:

- (a) Một shop nhỏ, một service Spring Boot + PostgreSQL, cần gửi email sau khi đặt hàng, khoảng 2.000 đơn/ngày.
- (b) Hệ thống tracking hành vi người dùng, 200.000 event/giây, nhiều team cùng dùng, cần đọc lại 7 ngày.
- (c) Hệ thống xử lý tác vụ nền có độ ưu tiên (VIP xử lý trước) và hẹn giờ chạy sau 15 phút.

**Lời giải.**

- (a) **Bảng database làm queue** (hoặc outbox + `SKIP LOCKED`). Cần at-least-once và nhất quán với đơn hàng: ghi đơn và job email trong cùng transaction là đảm bảo tốt nhất có thể. 2.000 đơn/ngày là quá nhỏ để biện minh cho một cluster broker. Email gửi lại hai lần thì chịu được, nhưng vẫn nên lưu `email_sent_at` để tránh.
- (b) **Kafka**. Throughput cao, retention 7 ngày để replay, nhiều team là nhiều consumer group độc lập, hệ sinh thái Connect để đẩy vào warehouse. Delivery: at-least-once là đủ, có thể nới `acks=1` nếu chấp nhận mất rất ít.
- (c) **RabbitMQ**. Có priority queue và delay message (plugin delayed message exchange hoặc TTL + dead letter exchange), ack từng message, routing theo loại tác vụ. Kafka không có priority và delay sẵn; làm giả bằng nhiều topic và consumer tự chờ là phức tạp không cần thiết.

## Câu hỏi phỏng vấn

### Junior

:::interview[Message broker là gì và giải quyết vấn đề gì?]{level=junior}
Thành phần trung gian nhận message từ producer và chuyển tới consumer để các service không gọi trực tiếp nhau. Nó giải bốn vấn đề của request-response: phải chờ (bất đồng bộ), phải biết nhau và chết theo nhau (decoupling), thêm bên nhận phải sửa bên gửi (fan-out), traffic đột biến (làm phẳng tải).
:::

:::interview[Queue (point-to-point) khác pub/sub thế nào?]{level=junior}
Queue: mỗi message chỉ được một consumer xử lý, các consumer chia nhau việc. Pub/sub: mỗi nhóm subscriber đều nhận đủ mọi message. Kafka gộp cả hai: các consumer group khác nhau là pub/sub, các consumer trong cùng group là queue.
:::

:::interview[Push và pull khác nhau thế nào?]{level=junior}
Push: broker chủ động đẩy message tới consumer (RabbitMQ, có `prefetch` để giới hạn số message chưa ack). Pull: consumer tự hỏi broker để lấy message (Kafka `poll`). Pull cho consumer tự kiểm soát tốc độ và gom batch, không bị dồn khi chậm; push cho latency thấp hơn khi tải nhẹ nhưng cần cơ chế backpressure.
:::

:::interview[At-most-once, at-least-once, exactly-once nghĩa là gì?]{level=junior}
At-most-once: message giao tối đa một lần, có thể mất (ack trước rồi mới xử lý). At-least-once: không mất nhưng có thể trùng (xử lý xong rồi mới ack, crash giữa hai bước thì nhận lại). Exactly-once: mỗi message có tác dụng đúng một lần; trên thực tế chỉ đạt được trong phạm vi hẹp (ví dụ transaction đọc-ghi trong Kafka) hoặc bằng at-least-once kết hợp consumer idempotent.
:::

### Mid

:::interview[Event khác command và response thế nào?]{level=mid}
Response gửi cho đúng bên đã hỏi, đồng bộ, và giá trị có thể thay đổi theo thời gian. Event là một sự việc đã xảy ra, đặt tên ở thì quá khứ (`OrderPlaced`), bất biến, có giá trị cho nhiều service, và bên phát không quan tâm ai xử lý. Command là mệnh lệnh gửi cho một bên cụ thể (`ReserveStock`) và thường mong có kết quả. Phân biệt rõ giúp thiết kế topic: event có thể fan-out thoải mái, command thường đi một chiều tới đúng một service sở hữu nó.
:::

:::interview[Bạn chọn message broker theo tiêu chí nào và theo thứ tự nào?]{level=mid}
Delivery guarantee trước (nghiệp vụ chịu mất hay chịu trùng), rồi chức năng (routing, delay, priority, replay, thứ tự, retention), rồi hiệu năng đo trên workload của mình, rồi khả năng mở rộng, cuối cùng là hệ sinh thái và năng lực vận hành của team. Hiệu năng mua thêm được, đảm bảo và chức năng thì không.
:::

:::interview[Khi nào dùng database làm queue thay vì broker?]{level=mid}
Khi tải vừa phải (vài trăm tới vài nghìn job/giây), một nhóm worker, và cần nhất quán với dữ liệu nghiệp vụ: ghi đơn và job trong cùng transaction loại bỏ dual write. Dùng `FOR UPDATE SKIP LOCKED`, lease `locked_until` để thu hồi job của worker chết, partial index trên dòng đang chờ. Chuyển sang broker khi cần fan-out, replay, hoặc tải làm database nghẽn.
:::

### Senior

:::interview[Làm sao publish event sau khi ghi database mà không bị lệch?]{level=senior}
Không có transaction chung giữa DB và broker nên `save()` rồi `send()` là dual write: một bên thành công, bên kia lỗi. Dùng transactional outbox: ghi event vào bảng outbox trong cùng transaction với dữ liệu nghiệp vụ; một relay (poller dùng `SKIP LOCKED`, hoặc CDC như Debezium đọc WAL/binlog) đẩy sang broker và đánh dấu đã gửi. Relay giao at-least-once nên consumer phải idempotent (bảng processed message theo event id, hoặc upsert theo khoá nghiệp vụ). Thứ tự giữ được nếu relay đẩy theo thứ tự và dùng key theo aggregate.
:::

:::interview[Thêm message broker vào hệ thống thì phải trả giá gì?]{level=senior}
Eventual consistency mà nghiệp vụ phải chấp nhận, message trùng nên consumer phải idempotent, thứ tự chỉ trong một partition, poison message cần DLQ, schema message thành API phải versioning, debug cần tracing, và phải giám sát consumer lag. Thiết kế sai thì thành distributed monolith qua message bus.
:::

:::interview[RabbitMQ và Kafka khác nhau về bản chất thế nào?]{level=senior}
RabbitMQ (classic/quorum queue) là broker thông minh, consumer đơn giản: broker routing qua exchange, push message, xoá khi ack, theo dõi trạng thái từng message; mạnh ở routing, priority, delay, task queue. Kafka là log phân tán, broker đơn giản, client thông minh: message được append và giữ theo retention, consumer tự giữ offset và pull; mạnh ở throughput, replay, nhiều consumer group độc lập. RabbitMQ Streams và Kafka share group đang làm hai bên gần nhau hơn, nhưng mô hình mặc định vẫn khác.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| message broker | /ˈmesɪdʒ ˈbrəʊkə/ | phần mềm trung gian chuyển message | "We put a message broker between the order service and its downstream consumers." |
| decoupling | /diːˈkʌplɪŋ/ | tách sự phụ thuộc | "Decoupling means a consumer outage doesn't take the producer down." |
| fan-out | /ˈfæn aʊt/ | một message tới nhiều bên nhận | "Pub/sub gives us fan-out without touching the publisher." |
| load levelling | /ləʊd ˈlevəlɪŋ/ | làm phẳng tải | "The queue acts as a buffer for load levelling during traffic spikes." |
| consumer lag | /kənˈsjuːmə læɡ/ | độ trễ của consumer so với message mới nhất | "We alert when consumer lag exceeds five minutes." |
| at-least-once | /ət liːst wʌns/ | giao ít nhất một lần, có thể trùng | "With at-least-once delivery, consumers must be idempotent." |
| dual write | /ˈdjuːəl raɪt/ | ghi vào hai hệ thống không cùng transaction | "Saving and then publishing is a dual write that can diverge." |
| transactional outbox | /trænˈzækʃənl ˈaʊtbɒks/ | bảng outbox ghi cùng transaction | "The transactional outbox makes the event commit atomically with the order." |
| dead letter queue | /ded ˈletə kjuː/ | hàng chờ cho message lỗi | "Poison messages go to a dead letter queue after five retries." |
| eventual consistency | /ɪˈventʃuəl kənˈsɪstənsi/ | nhất quán sau một khoảng thời gian | "The inventory view is eventually consistent, usually within a second." |

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
