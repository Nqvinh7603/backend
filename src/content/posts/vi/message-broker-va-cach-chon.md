---
title: "Message broker: 4 bài toán của request-response và cách chọn broker"
description: "Vì sao cần message broker: bốn bài toán gọi đồng bộ không giải được, cái giá phải trả, event khác response thế nào, và cách chọn giữa database-as-queue, Redis, RabbitMQ, NATS, Pulsar và Kafka."
date: 2026-11-18
area: system-design
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [message-broker, async-messaging, pub-sub, load-leveling, skip-locked, rabbitmq]
---

> Cụm bài **Kafka và message broker**: **1. Message broker: 4 bài toán của request-response và cách chọn broker** · [2. Vì sao Kafka nhanh và bền: log, zero-copy, batching, replication](/posts/kafka-vi-sao-nhanh-va-ben) · [3. Cấu hình Kafka theo mục tiêu: throughput, latency, durability, availability](/posts/cau-hinh-kafka-theo-muc-tieu)

:::summary
```mermaid
flowchart TB
  A["Order service"] -->|"publish OrderCreated"| X[("Broker")]
  X --> B["Inventory"]
  X --> C["Notification"]
  X --> D["Analytics"]
  X -.->|"thêm consumer, không sửa producer"| E["Loyalty"]
```

- Request-response: latency là **tổng** các lần gọi, độ sẵn sàng là **tích**: ba service 99,9% còn ~99,7%.
- Broker giải bốn bài toán: chờ nhau, chết theo nhau, thêm bên nhận, traffic đột biến.
- Cái giá: eventual consistency, message trùng (consumer idempotent), thứ tự chỉ trong partition, debug khó.
- Chọn broker: **delivery guarantee → chức năng → hiệu năng → mở rộng → hệ sinh thái**.
- Bẫy số 1: `save()` rồi `send()` là dual write, hai bên có thể lệch; dùng transactional outbox.

**Đọc tiếp nếu:** một đơn hàng của bạn phải báo cho năm hệ thống, hoặc đợt khuyến mãi làm database sập.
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

## 1. Vấn đề

Tạo đơn gọi HTTP lần lượt Inventory, Notification, Analytics: Analytics chết thì không ai đặt hàng được. Đợt sale, event tracking lên 30.000 ghi/giây, database chịu 8.000 và sập.

## 2. Ý chính

Gọi đồng bộ như gọi điện thoại: hai bên phải rảnh cùng lúc. **Message broker** như bưu điện: người gửi bỏ thư rồi đi, người nhận lấy khi sẵn sàng.

| Bài toán của request-response | Broker giải bằng |
| --- | --- |
| Gửi một thông điệp cho nhiều service, chờ từng bên | Gửi **một lần** vào topic, đi tiếp (**bất đồng bộ**) |
| Phải biết nhau, một bên chậm kéo bên kia (**cascading failure**) | Producer và consumer chỉ biết broker (**decoupling**); consumer chết thì message nằm chờ |
| Thêm bên nhận là sửa producer | Thêm **consumer group** subscribe topic (**fan-out**) |
| Traffic đột biến làm sập DB | Queue hấp thụ đỉnh, worker xả theo sức DB, ghi theo batch (**load levelling**) |

**Cái giá:** dữ liệu khớp sau một khoảng trễ (**eventual consistency**); message có thể đến hai lần, nên consumer phải **idempotent**; thứ tự chỉ giữ trong một partition; message lỗi mãi cần **dead letter queue**.

Schema message là API: đổi kiểu `amount` từ số sang chuỗi làm vỡ mọi consumer.

### 2.1 Chọn broker nào?

Lọc theo **delivery guarantee** và **chức năng** trước; hiệu năng mua thêm được (node, partition), còn đảm bảo giao nhận là thuộc tính kiến trúc.

| Broker | Dùng khi | Không dùng khi |
| --- | --- | --- |
| **Bảng database** + `SKIP LOCKED` | job nội bộ, outbox, vài nghìn việc/ngày; cùng transaction với dữ liệu | hàng chục nghìn message/giây |
| **Redis Streams** | queue nhẹ, ngắn hạn, đã có Redis | không chấp nhận mất ghi khi failover |
| **RabbitMQ** | task queue, routing, priority, delay | cần replay dài ngày (classic/quorum queue) |
| **Kafka** | event streaming, nhiều team, replay theo offset, CDC | cần priority, delay, routing phức tạp |
| Redis **Pub/Sub** | invalidate cache, cập nhật UI realtime | mọi thứ không được mất: subscriber offline là mất hẳn |

## 3. Trong Java

```java
// Sai: dual write. Commit xong mà send lỗi thì không ai biết đơn tồn tại.
@Transactional
public void placeOrder(Order order) {
    orders.save(order);
    kafka.send("orders", new OrderPlaced(order.id(), order.total()));
}

// Đúng: transactional outbox. Event ghi cùng transaction với đơn.
@Transactional
public void placeOrderWithOutbox(Order order) {
    orders.save(order);
    outbox.save(new OutboxEvent("orders", order.id().toString(),
            json(new OrderPlaced(order.id(), order.total()))));
}
// Relay (poller hoặc Debezium đọc WAL/binlog) đẩy bảng outbox sang broker: at-least-once.
// Consumer lưu event id đã xử lý (UNIQUE) để bỏ qua bản trùng.
```

Bảng database làm queue: dùng `FOR UPDATE SKIP LOCKED` để hai worker không lấy trùng việc.

::::deep[Database làm queue đúng cách và distributed monolith]
```sql
WITH next AS (
  SELECT id FROM order_queue
  WHERE status = 'NEW' AND available_at <= now()
  ORDER BY id LIMIT 5
  FOR UPDATE SKIP LOCKED
)
UPDATE order_queue q
SET status = 'IN_PROCESSING', attempts = q.attempts + 1, locked_until = now() + interval '5 minutes'
FROM next WHERE q.id = next.id
RETURNING q.order_no, q.payload;
```

- Đừng giữ transaction mở trong lúc gọi API ngoài 30 giây: mỗi worker giữ một connection, pool cạn. Transaction 1 đánh dấu `IN_PROCESSING` + lease rồi commit; xử lý; transaction 2 đánh dấu `DONE`. Job dọn trả việc quá hạn lease về `NEW`, quá 5 lần thì `FAILED`.
- **Distributed monolith qua message bus**: A publish command rồi **chờ** B trả lời qua topic khác, B lại chờ C. Vẫn gắn chặt như HTTP, chỉ chậm và khó debug hơn. Broker không tự tạo decoupling; ranh giới service đúng mới tạo.
- **Dung lượng queue**: đỉnh 30.000/giây trong 10 phút, worker xả 8.000/giây, queue phải chứa ~13 triệu message và cần thêm ~27 phút để xả.
::::

## 4. Làm việc với AI

**Giao cho AI:** code producer/consumer, bảng outbox và relay, test consumer nhận trùng message.

**Tự kiểm:**

- [ ] Không có `save()` rồi `send()` trong cùng method mà không có outbox.
- [ ] Consumer idempotent: có bảng event id đã xử lý hoặc upsert theo khoá nghiệp vụ.
- [ ] Không gọi publish hay HTTP giữa `@Transactional` dài.
- [ ] Có DLQ và giới hạn số lần retry.

## 5. Bài tập

### Bài 1: Chọn broker cho ba hệ thống

(a) Shop nhỏ, một Spring Boot + PostgreSQL, gửi email sau khi đặt hàng, 2.000 đơn/ngày. (b) Tracking hành vi 200.000 event/giây, nhiều team, cần đọc lại 7 ngày. (c) Tác vụ nền có ưu tiên (VIP trước), hẹn chạy sau 15 phút. AI đề xuất Kafka cho cả ba. Bạn chọn gì?

::::deep[Lời giải Bài 1]
- **(a) Bảng database** (outbox + `SKIP LOCKED`): ghi đơn và job email cùng transaction là đảm bảo tốt nhất; 2.000 đơn/ngày không biện minh được một cluster.
- **(b) Kafka**: throughput, retention 7 ngày để replay, nhiều consumer group độc lập, Kafka Connect đẩy vào warehouse.
- **(c) RabbitMQ**: có priority queue và delay (plugin hoặc TTL + dead letter exchange). Kafka không có sẵn hai thứ này; làm giả là phức tạp không cần thiết.
- "Một broker cho mọi thứ" chỉ đúng khi chi phí vận hành thêm hệ thống lớn hơn cái giá của lựa chọn sai.
::::

### Bài 2: Đọc sự cố: đơn có, email không

Mỗi ngày ~0,1% đơn không có email xác nhận. Log có vài dòng `TimeoutException` từ `kafka.send` ngay sau `orders.save`, trong method `@Transactional`. Chẩn đoán và sửa.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** dual write. `send` lỗi (hoặc bị nuốt vì bất đồng bộ) nhưng đơn đã commit, nên event không bao giờ tới broker. Ngược lại, nếu `send` thành công mà transaction rollback thì có email cho đơn không tồn tại.
- **Ngay:** job đối soát tìm đơn không có event trong 24 giờ qua và phát lại.
- **Sửa gốc:** transactional outbox; consumer email idempotent theo `orderId` vì relay giao at-least-once.
::::

## Tóm tắt

- Request-response: latency cộng dồn, độ sẵn sàng nhân dồn.
- Broker cho bất đồng bộ, decoupling, fan-out, dàn đều tải.
- Đổi lại: eventual consistency, message trùng, thứ tự chỉ trong partition.
- Chọn theo delivery guarantee và chức năng trước hiệu năng.
- Ghi DB và publish thì dùng outbox; Redis Pub/Sub không phải queue.

Đọc tiếp: [Phần 2: Vì sao Kafka nhanh và bền](/posts/kafka-vi-sao-nhanh-va-ben).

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
