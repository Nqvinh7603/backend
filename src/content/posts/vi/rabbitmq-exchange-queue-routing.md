---
title: "RabbitMQ: exchange, binding, routing key và khi nào chọn thay Kafka"
description: "RabbitMQ cơ bản cho backend Java: bốn loại exchange (direct, topic, fanout, headers), binding và routing key, quorum queue, message không route được đi đâu, và khi nào RabbitMQ hợp hơn Kafka."
date: 2026-12-05
area: messaging
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [rabbitmq, exchange, routing-key, quorum-queue, message-broker]
---

> Cụm bài **RabbitMQ**: **1. Exchange, binding và routing key** · [2. Ack, prefetch, DLX và retry](/posts/rabbitmq-ack-prefetch-dlx-retry)

:::summary
```mermaid
flowchart LR
  P["Producer"] -->|"key order.paid.vn"| X{{"Exchange orders (topic)"}}
  X -->|"order.paid.*"| Q1["Queue billing"]
  X -->|"order.#"| Q2["Queue audit"]
  X -.->|"không khớp"| Q3["Queue shipping"]
  Q1 --> C1["Consumer"]
  Q2 --> C2["Consumer"]
```

- Producer **không gửi vào queue**; nó gửi vào **exchange** kèm một **routing key**.
- **Binding** là luật "exchange → queue"; exchange so routing key với binding key để chia message.
- Bốn loại: **direct** (khớp đúng), **topic** (`*` một từ, `#` nhiều từ), **fanout** (gửi tất), **headers**.
- Message không khớp binding nào bị **bỏ im lặng**, trừ khi bật `mandatory` hoặc alternate exchange.
- Chọn RabbitMQ cho **task queue, routing, delay, priority**; chọn Kafka khi cần **đọc lại** và nhiều nhóm đọc.

**Đọc tiếp nếu:** bạn cần chia việc cho worker theo loại, hoặc phải giải thích trong phỏng vấn vì sao không "Kafka cho mọi thứ".
:::

::::sheet
### Ghi nhớ
- Producer → exchange → (binding) → queue → consumer.
- Default exchange `""`: routing key chính là tên queue.
- Topic: `order.*` khớp `order.paid`, không khớp `order.paid.vn`; `order.#` khớp cả hai.
- Bền: quorum queue + message persistent + publisher confirm.
### Điểm phỏng vấn
- Exchange khác queue? → Exchange chỉ routing, không lưu; queue mới lưu message.
- Thêm consumer mới nhận mọi event? → Tạo queue riêng, bind vào exchange; không dùng chung queue.
- Khi nào RabbitMQ hơn Kafka? → Task queue, routing linh hoạt, delay, priority, request/reply.
### Lỗi thường gặp
- Hai service đọc chung một queue để "cùng nhận": thực ra chia nhau, mỗi message một bên.
- Không bật `mandatory`, routing key gõ sai, message mất mà không log nào.
- Dùng classic queue cho dữ liệu tiền: node chết là mất.
::::

## 1. Vấn đề

Shop gửi 20.000 việc/giờ: email, PDF hoá đơn, đồng bộ kho. Mọi thứ đi chung một queue, nên 3.000 PDF chậm chặn email reset mật khẩu 10 phút. Muốn tách việc theo loại mà producer không phải biết có bao nhiêu worker.

## 2. Ý chính

RabbitMQ giống **bưu cục phân loại**: producer gửi thư vào **exchange** kèm **routing key** (địa chỉ). Exchange xem các **binding** (luật phân loại) để bỏ thư vào **queue** phù hợp. Consumer đọc từ queue. Exchange không lưu gì; chỉ queue lưu.

| Loại exchange | Luật khớp | Ví dụ |
| --- | --- | --- |
| **direct** | routing key = binding key | `email` → queue email, `pdf` → queue pdf |
| **topic** | mẫu theo dấu chấm: `*` đúng một từ, `#` không hoặc nhiều từ | `order.*.vn` cho đơn ở Việt Nam |
| **fanout** | bỏ qua key, gửi mọi queue đã bind | xoá cache trên mọi instance |
| **headers** | so header (`x-match: all/any`) | ít dùng; topic thường đủ |

Hai mô hình dựng từ cùng khối này:

- **Work queue**: nhiều consumer đọc **một** queue, mỗi message đi đúng một consumer. Dùng để chia tải.
- **Pub/sub**: mỗi service một queue riêng, cùng bind vào exchange. Mỗi service nhận đủ.

### 2.1 Message có bền không?

Cần đủ ba thứ: **quorum queue** (sao chép qua 3 node bằng Raft; RabbitMQ 4.0 đã bỏ mirrored classic queue), message **persistent**, và **publisher confirm** (broker báo đã ghi). Thiếu một là có đường mất.

### 2.2 Khi nào RabbitMQ, khi nào Kafka?

| | Dùng RabbitMQ khi | Dùng Kafka khi |
| --- | --- | --- |
| Mô hình | việc cần làm một lần, xong là xoá | sự kiện cần giữ, nhiều nhóm đọc lại |
| Routing | theo loại, vùng, tenant, mẫu key | theo topic, key → partition |
| Tính năng | delay, priority, TTL, request/reply | replay theo offset, giữ dữ liệu nhiều ngày, nhiều tuần |
| Quy mô | vài chục nghìn msg/s | hàng trăm nghìn msg/s trở lên |

## 3. Trong Java

Spring AMQP khai báo exchange, queue, binding dạng bean; app khởi động là tạo trên broker.

```java
@Bean TopicExchange orders() { return new TopicExchange("orders"); }
@Bean Queue billing() { return QueueBuilder.durable("billing").quorum().build(); }
@Bean Binding billingBinding() {
    return BindingBuilder.bind(billing()).to(orders()).with("order.paid.*");
}

// cần spring.rabbitmq.publisher-returns: true, thiếu thì returns callback không bao giờ chạy
rabbit.setMandatory(true);                      // không route được thì trả về, không bỏ im lặng
rabbit.setReturnsCallback(r -> log.warn("unroutable {}", r.getRoutingKey()));
rabbit.convertAndSend("orders", "order.paid.vn", event);   // → billing
rabbit.convertAndSend("orders", "order.created.vn", event); // → không vào billing
```

Ngôn ngữ khác: Go `amqp091-go`; Node.js `amqplib`; cùng mô hình exchange/queue/binding.

## 4. Làm việc với AI

**Giao cho AI:** sinh khai báo exchange/queue/binding và test Testcontainers gửi từng routing key.

**Tự kiểm trong code AI viết:**

- [ ] Mỗi service nhận đủ event có queue riêng, không dùng chung queue.
- [ ] Binding key topic đúng số từ: `*` hay `#`.
- [ ] Queue dữ liệu quan trọng là quorum, không phải classic.
- [ ] Có `mandatory` + `publisher-returns: true` + returns callback, hoặc alternate exchange.
- [ ] Bật publisher confirm (`publisher-confirm-type: correlated`).

## 5. Bài tập

### Bài 1: Duyệt routing AI viết

AI viết: "Exchange `notify` kiểu topic, queue `sms` bind `user.*`, queue `email` bind `user.*`. Gửi `user.signup.vip` sẽ tới cả hai queue." Đúng không? Sửa thế nào để `sms` chỉ nhận khách VIP còn `email` nhận mọi sự kiện user?

::::deep[Lời giải Bài 1]
Sai: `*` khớp đúng một từ, nên `user.*` không khớp `user.signup.vip` (ba từ). Message không khớp binding nào và bị bỏ im lặng.

Sửa: `email` bind `user.#` (mọi sự kiện user), `sms` bind `user.*.vip`. Thêm `mandatory=true` để lần sau gõ sai key thì có log. Test: gửi `user.signup`, `user.signup.vip`, kiểm số message ở từng queue.
::::

## Tóm tắt

- Producer gửi vào exchange với routing key; binding quyết định queue nào nhận.
- Direct khớp đúng, topic khớp mẫu, fanout gửi tất.
- Chung queue là chia việc; queue riêng là mỗi bên nhận đủ.
- Bền cần quorum queue, message persistent và publisher confirm.
- RabbitMQ cho task queue và routing; Kafka cho log sự kiện đọc lại được.

Đọc thêm: [Kafka hay RabbitMQ: chọn theo 8 tình huống thật](/posts/kafka-vs-rabbitmq-khi-nao-chon).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| exchange | /ɪksˈtʃeɪndʒ/ | bộ định tuyến message | "The exchange routes messages; only queues store them." |
| binding | /ˈbaɪn.dɪŋ/ | luật nối exchange với queue | "Each service binds its own queue to the orders exchange." |
| routing key | /ˈruː.t̬ɪŋ kiː/ | khoá định tuyến | "The routing key encodes the event type and the region." |
| fanout | /ˈfæn.aʊt/ | phát tới mọi queue | "We use a fanout exchange to evict caches on every instance." |
| quorum queue | /ˈkwɔːr.əm kjuː/ | queue sao chép bằng Raft | "Payment queues are quorum queues replicated across three nodes." |
| publisher confirm | /ˈpʌb.lɪ.ʃɚ kənˈfɝːm/ | broker xác nhận đã nhận | "We only mark the outbox row sent after the publisher confirm." |
| unroutable | /ʌnˈruː.t̬ə.bəl/ | không route được | "Unroutable messages are dropped unless the mandatory flag is set." |
