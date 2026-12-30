---
title: "Message broker: 4 bài toán của request-response và cách chọn broker"
description: "Tạo đơn phải gọi ba dịch vụ khác, và dịch vụ thống kê chết là không ai đặt được hàng. Message broker gỡ chuyện đó ra sao, bắt bạn trả giá gì, và khi nào một bảng trong database đã đủ."
date: 2026-11-18
area: messaging
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [message-broker, async-messaging, pub-sub, load-leveling, skip-locked, rabbitmq]
---

> Cụm bài **Kafka và message broker**: **1. Message broker: 4 bài toán của request-response và cách chọn broker** · [2. Vì sao Kafka nhanh và bền: log, zero-copy, batching, replication](/posts/kafka-vi-sao-nhanh-va-ben) · [3. Cấu hình Kafka theo mục tiêu: throughput, latency, durability, availability](/posts/cau-hinh-kafka-theo-muc-tieu)

:::summary
Khi dịch vụ đặt hàng gọi lần lượt từng dịch vụ khác, nó chậm bằng tổng của tất cả và chết theo bất kỳ cái nào. Broker cho bên gửi để message lại rồi đi tiếp, bên nhận xử lý khi rảnh. Đổi lại, message có thể tới trễ hoặc tới hai lần. Với vài nghìn việc mỗi ngày, một bảng trong database thường là đủ.
:::

::::sheet
### Request-response làm tăng latency và giảm độ sẵn sàng
Bên gọi phải chờ response, nên nó chậm hoặc lỗi theo mọi service nó gọi. Latency của chuỗi là tổng các lần gọi, còn độ sẵn sàng là tích.

| Ba service | Kết quả cả chuỗi |
| --- | --- |
| Mỗi cái 99,9% sẵn sàng | còn khoảng 99,7% |
| Mỗi cái mất 50 ms | chờ 150 ms |
| Một cái chết | cả chuỗi lỗi |

### Bốn bài toán message broker giải quyết
Bên gửi ghi message vào broker rồi làm việc tiếp. Broker giữ message và chuyển tới từng bên nhận.

- API xử lý bất đồng bộ, chỉ chờ vài ms để ghi message.
- Nhờ **decoupling**, bên nhận chết thì message chờ trong broker.
- Nhờ **fan-out**, thêm bên nhận mà không sửa producer.
- Khi traffic đột biến, broker dàn đều tải trước database.

### Pub/sub và consumer group
Producer publish event vào topic, service nào cần thì subscribe. Mỗi consumer group nhận đủ mọi message, còn các instance trong một group chia nhau xử lý.

```mermaid
flowchart TD
  A["Order service"] -->|OrderCreated| X[("Topic orders")]
  X --> B["Inventory"]
  X --> C["Notification"]
  X --> D["Analytics"]
  X -.->|subscribe mới| E["Loyalty"]
```

### Xử lý message trùng, lệch thứ tự, dual write và poison message
Dùng broker thì hệ thống phức tạp hơn, trễ hơn và tốn thêm chi phí. **Event** là việc đã xảy ra nên không đổi và đọc lại được, còn **command** là yêu cầu gửi cho một bên.

| Vấn đề | Cách xử lý |
| --- | --- |
| Message trùng (at-least-once) | consumer idempotent |
| Thứ tự chỉ đúng trong một partition | chọn key phù hợp |
| `save()` xong mà `send()` lỗi | transactional outbox |
| Poison message (luôn xử lý lỗi) | dead letter queue |

### Thứ tự tiêu chí khi chọn message broker
Xét đảm bảo giao nhận và chức năng trước, vì thêm máy không bù được hai thứ này. Sau đó mới benchmark hiệu năng.

```mermaid
flowchart TD
  A["Delivery guarantee"] --> B["Chức năng"]
  B --> C["Hiệu năng trên workload thật"]
  C --> D["Khả năng mở rộng"]
  D --> E["Hệ sinh thái"]
```

### Ghi nhớ
- Gọi trực tiếp khi cần kết quả để đi tiếp.
- Dùng pub/sub khi chỉ báo một việc đã xảy ra.
- Dùng bảng database làm queue với `FOR UPDATE SKIP LOCKED`.
- Redis Pub/Sub làm mất message nếu consumer offline.
### Điểm phỏng vấn
- Broker giải bài toán gì? → Bất đồng bộ, decoupling, fan-out và dàn đều tải.
- Event khác response thế nào? → Event không đổi, gửi nhiều bên và đọc lại được.
- `save()` rồi `send()` sai ở đâu? → Đó là dual write, sửa bằng transactional outbox.
### Lỗi thường gặp
- Chọn broker "nhanh nhất" trước khi xét đảm bảo giao nhận.
- Gửi command rồi giữ request chờ reply, thành distributed monolith.
- Quên rằng schema của message vẫn là API.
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

Hàm tạo đơn gọi lần lượt Inventory, Notification rồi Analytics qua HTTP, mỗi cái khoảng 50 ms, nên khách chờ 150 ms. Một chiều Analytics chết, và cả cửa hàng không nhận được đơn nào. Gọi nối đuôi thì thời gian cộng lại, còn độ sẵn sàng nhân với nhau: ba dịch vụ 99,9% chỉ còn khoảng 99,7%.

## Gửi event qua message broker thay cho gọi HTTP lần lượt

**Broker giữ message ở giữa, nên bên gửi ghi xong là đi tiếp và bên nhận chết cũng không làm mất đơn.**

```mermaid
flowchart TB
  A["Order service"] -->|"publish OrderCreated"| X[("Broker")]
  X --> B["Inventory"]
  X --> C["Notification"]
  X --> D["Analytics"]
  X -.->|"thêm consumer, không sửa producer"| E["Loyalty"]
```

| Tình huống | Gọi HTTP lần lượt | Qua broker |
| --- | --- | --- |
| Khách chờ | Tổng thời gian mọi dịch vụ | Vài mili giây để ghi message |
| Analytics chết | Không tạo được đơn | Message nằm chờ, bật lại thì đọc tiếp |
| Thêm Loyalty | Sửa code đặt hàng | Loyalty tự đăng ký nghe topic |

Mỗi dịch vụ phía sau là một consumer group, nhận đủ mọi message.

Việc khách cần biết ngay, như thẻ có bị từ chối không, vẫn gọi đồng bộ. Đừng gửi lệnh lên broker rồi đứng đợi trả lời ở topic khác: hai bên vẫn phải chạy cùng lúc mà lại khó tìm lỗi hơn.

## Đặt message broker trước database khi lượt ghi tăng đột biến

**Broker chứa phần ghi vượt sức database, để worker ghi dần theo lô. Đổi lại, số liệu tới trễ.**

| Trong đợt sale | Con số |
| --- | --- |
| Lượt ghi tới | 30.000 mỗi giây |
| Database chịu được | 8.000 mỗi giây |
| Dư ra | 22.000 mỗi giây |
| Dồn lại sau đỉnh 10 phút | Khoảng 13 triệu message |
| Ghi hết phần dồn | Thêm chừng 27 phút |

Tính trước dung lượng để chứa từng đó message. Người xem báo cáo phải chấp nhận số liệu trễ nửa tiếng.

## Sửa lỗi dual write bằng transactional outbox

**Lưu đơn rồi gửi message là ghi hai nơi, có thể chỉ một nơi thành công. Hãy ghi event vào database cùng transaction với đơn.**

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

Đây là transactional outbox: một tiến trình riêng đọc bảng outbox và gửi đi. Nó có thể gửi xong rồi chết trước khi đánh dấu, nên lần sau gửi lại. Vì vậy:

- Consumer phải chịu được message tới hai lần (idempotent), thường bằng cách lưu id đã xử lý.
- Message lỗi mãi thì chuyển sang dead letter queue, nếu không nó chặn những cái phía sau.
- Cấu trúc message là một API: đổi `amount` từ số sang chuỗi thì mọi consumer đang đọc đều hỏng.

## Chọn bảng PostgreSQL, RabbitMQ, Kafka hay Redis làm queue

**Vài nghìn việc mỗi ngày thì một bảng PostgreSQL là đủ. Broker chỉ cần khi tải hoặc cách dùng vượt quá nó.**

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

`FOR UPDATE SKIP LOCKED` giúp hai worker không lấy trùng một dòng. Commit rồi mới làm việc, vì giữ transaction mở trong lúc gọi API 30 giây sẽ làm hết connection pool. Worker chết thì một job dọn trả việc quá `locked_until` về `NEW`.

| Nhu cầu | Chọn |
| --- | --- |
| Tới hàng chục nghìn message mỗi giây thì bảng bắt đầu chậm | Một trong các loại dưới đây |
| Xong là bỏ, cần ưu tiên hoặc hẹn giờ | RabbitMQ |
| Nhiều team cùng đọc, đọc lại dữ liệu cũ | Kafka |
| Queue nhẹ, chịu được mất vài message khi failover | Redis Streams |
| Báo xoá cache, cập nhật màn hình | Redis Pub/Sub, ai không kết nối lúc đó là mất luôn |

Kafka và RabbitMQ có [bài so sánh riêng](https://steelreed.com/posts/kafka-vs-rabbitmq-khi-nao-chon/).

## Bài tập

### Bài 1: Chọn broker cho ba hệ thống

(a) Shop nhỏ, một Spring Boot và PostgreSQL, gửi email sau khi đặt hàng, 2.000 đơn mỗi ngày. (b) Theo dõi hành vi 200.000 event mỗi giây, nhiều team đọc, cần đọc lại 7 ngày. (c) Việc nền có ưu tiên cho khách VIP và hẹn chạy sau 15 phút. AI đề xuất Kafka cho cả ba. Bạn chọn gì?

::::deep[Lời giải Bài 1]
(a) Bảng database. Đơn và việc gửi email ghi chung một transaction, không cách nào chắc hơn, và 2.000 đơn mỗi ngày chưa đáng để vận hành thêm một cluster.

(b) Kafka. Nó chịu được lượng này, giữ 7 ngày để đọc lại, và mỗi team là một consumer group riêng.

(c) RabbitMQ. Nó có priority queue, và quorum queue có sẵn hẹn giờ giao từ bản 4.4; bản cũ hơn dùng TTL với dead letter exchange. Kafka không có hai thứ này, tự dựng thì tốn công mà vẫn kém.

Dùng một broker cho cả ba chỉ hợp lý khi không đủ người vận hành hai hệ thống. Khi đó ghi rõ phần nào mình phải tự làm bù.
::::

### Bài 2: Tìm lỗi đơn đã lưu nhưng không có email xác nhận

Mỗi ngày khoảng 0,1% đơn không có email xác nhận. Log có vài dòng `TimeoutException` từ `kafka.send` ngay sau `orders.save`, trong một method `@Transactional`. Chuyện gì đang xảy ra và bạn sửa thế nào?

::::deep[Lời giải Bài 2]
Đây là dual write. `send` chạy bất đồng bộ nên lỗi của nó không làm method dừng lại, đơn vẫn commit, còn event thì không bao giờ tới broker. Chiều ngược lại cũng có: `send` xong mà transaction rollback thì khách nhận email cho một đơn không tồn tại.

Trước mắt, viết một job tìm những đơn trong 24 giờ qua chưa có event và gửi lại. Sau đó chuyển sang outbox. Vì outbox có thể gửi trùng, consumer gửi email phải kiểm `orderId` xem đã gửi chưa.
::::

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
