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
Broker đổi bốn lợi ích lấy độ phức tạp, độ trễ và chi phí. **Event** là sự việc đã xảy ra, immutable, phát lại được; **command** là mệnh lệnh cho một bên.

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
- Event khác response? → Event immutable, cho nhiều bên, phát lại được.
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

Hàm tạo đơn gọi lần lượt Inventory, Notification rồi Analytics qua HTTP, mỗi cái khoảng 50 ms. Khách chờ 150 ms. Một chiều Analytics chết, và cả cửa hàng không nhận được đơn nào, chỉ vì dịch vụ đếm số liệu.

Gọi nối đuôi như vậy thì thời gian cộng lại, còn độ sẵn sàng nhân với nhau. Mỗi dịch vụ sống 99,9% thời gian thì cả ba cùng sống chỉ còn khoảng 99,7%. Tháng sau có thêm Loyalty muốn biết đơn mới để tích điểm, bạn lại mở code đặt hàng ra thêm một lời gọi thứ tư.

## Để thư lại rồi đi tiếp

Gọi HTTP giống gọi điện thoại, hai bên phải rảnh cùng một lúc. Message broker giống bưu điện: bên gửi để thư lại rồi đi, bên nhận tới lấy khi sẵn sàng.

```mermaid
flowchart TB
  A["Order service"] -->|"publish OrderCreated"| X[("Broker")]
  X --> B["Inventory"]
  X --> C["Notification"]
  X --> D["Analytics"]
  X -.->|"thêm consumer, không sửa producer"| E["Loyalty"]
```

Dịch vụ đặt hàng gửi một message `OrderCreated` vào một topic, mất vài mili giây, rồi trả lời khách. Mỗi dịch vụ phía sau là một consumer group và nhận đủ mọi message. Analytics chết thì message của nó nằm chờ trong broker, bật lại là đọc tiếp. Loyalty vào sau thì tự đăng ký nghe topic, code đặt hàng không đổi một dòng.

Đừng chuyển hết sang kiểu này. Thẻ có bị từ chối không thì khách phải biết ngay, lời gọi đó cứ để đồng bộ. Cũng đừng gửi một lệnh lên broker rồi đứng đợi câu trả lời ở topic khác. Hai bên vẫn phải sống cùng lúc như khi gọi HTTP, chỉ là khó tìm lỗi hơn.

## Đợt sale 30.000 lượt ghi mỗi giây

Ngày thường, event theo dõi hành vi ghi thẳng vào database. Tới đợt sale, nó lên 30.000 lượt ghi mỗi giây trong khi database chịu được 8.000, và database sập.

Đặt broker ở giữa thì đỉnh tải dồn vào đó, worker lấy ra đúng sức của database và ghi theo lô. Nhớ tính trước chỗ chứa. Mỗi giây dư 22.000 message, đỉnh kéo dài 10 phút là khoảng 13 triệu, hết đỉnh rồi vẫn cần thêm chừng 27 phút mới ghi xong. Người xem báo cáo phải chấp nhận số liệu trễ nửa tiếng.

## Đơn đã lưu mà message không đi

Cái giá đầu tiên hiện ra ngay ở đoạn code ai cũng viết lúc mới làm. Lưu đơn vào database rồi gửi message là ghi vào hai nơi (dual write), và không có gì bảo đảm cả hai cùng xong.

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

Cách thứ hai gọi là transactional outbox. Event nằm trong database cùng đơn hàng, một tiến trình riêng đọc bảng đó và gửi đi. Nó có thể gửi xong rồi chết trước khi kịp đánh dấu, lần sau gửi lại. Vì vậy consumer nào cũng phải chịu được một message tới hai lần (idempotent), thường bằng cách lưu id đã xử lý.

Còn hai chuyện nữa nên lo từ ngày đầu. Message lỗi mãi phải có chỗ riêng để chuyển sang, gọi là dead letter queue, nếu không nó chặn những cái phía sau. Và cấu trúc message là một API: đổi `amount` từ số sang chuỗi thì mọi consumer đang đọc đều hỏng.

## Bắt đầu từ cái bảng đang có

Với vài nghìn việc mỗi ngày và PostgreSQL đã chạy sẵn, mình để việc trong một bảng. `FOR UPDATE SKIP LOCKED` giúp hai worker không lấy trùng một dòng.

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

Câu này chạy trong một transaction ngắn, commit rồi mới đi làm việc. Giữ transaction mở trong lúc gọi một API mất 30 giây thì mỗi worker chiếm một connection và pool cạn rất nhanh. Worker chết giữa chừng thì một job dọn thấy `locked_until` đã qua và trả việc về `NEW`.

Bảng bắt đầu đuối khi lên hàng chục nghìn message mỗi giây. Lúc đó, việc làm xong là bỏ, cần ưu tiên hay hẹn giờ thì chọn RabbitMQ. Nhiều team cùng đọc và muốn đọc lại dữ liệu mấy ngày trước thì chọn Kafka. Redis Streams dùng được cho queue nhẹ nếu bạn chịu được việc mất vài message khi Redis chuyển máy. Redis Pub/Sub thì chỉ để báo xoá cache hay cập nhật màn hình, vì ai không kết nối đúng lúc đó là mất luôn. Phần chọn giữa hai cái lớn có [bài riêng](https://steelreed.com/posts/kafka-vs-rabbitmq-khi-nao-chon/).

## Bài tập

### Bài 1: Chọn broker cho ba hệ thống

(a) Shop nhỏ, một Spring Boot và PostgreSQL, gửi email sau khi đặt hàng, 2.000 đơn mỗi ngày. (b) Theo dõi hành vi 200.000 event mỗi giây, nhiều team đọc, cần đọc lại 7 ngày. (c) Việc nền có ưu tiên cho khách VIP và hẹn chạy sau 15 phút. AI đề xuất Kafka cho cả ba. Bạn chọn gì?

::::deep[Lời giải Bài 1]
(a) Bảng database. Đơn và việc gửi email ghi chung một transaction, không cách nào chắc hơn, và 2.000 đơn mỗi ngày chưa đáng để nuôi một cluster.

(b) Kafka. Nó chịu được lượng này, giữ 7 ngày để đọc lại, và mỗi team là một consumer group riêng.

(c) RabbitMQ. Nó có priority queue, và quorum queue có sẵn hẹn giờ giao từ bản 4.4; bản cũ hơn dùng TTL với dead letter exchange. Kafka không có hai thứ này, tự dựng thì tốn công mà vẫn kém.

Dùng một broker cho cả ba chỉ hợp lý khi không đủ người vận hành hai hệ thống. Khi đó ghi rõ phần nào mình phải tự làm bù.
::::

### Bài 2: Đơn có, email không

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
