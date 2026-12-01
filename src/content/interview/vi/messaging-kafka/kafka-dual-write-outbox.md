---
title: "Dual write là gì, và làm sao publish event sau khi ghi DB mà không bị lệch (transactional outbox, CDC)?"
level: mid
access: free
order: 520
subtopic: reliable-processing
tags: [outbox, dual-write, cdc]
posts: [kafka-dual-write-exactly-once-va-thu-tu, message-broker-va-cach-chon, distributed-transaction-saga-2pc-outbox]
related: [idempotent-kafka-consumer, kafka-transactions-exactly-once, kafka-ordering-guarantees]
quiz:
  question: "Trong một method `@Transactional`, service gọi `orderRepo.save()` rồi `kafkaTemplate.send()`; sau đó commit DB thất bại. Kết quả có thể là gì?"
  options:
    - "Event đã lên Kafka trong khi đơn bị rollback"
    - "Kafka tự huỷ event vì transaction DB rollback"
    - "Không sao, `@Transactional` mặc định bao luôn Kafka"
    - "Event nằm chờ trong buffer tới khi DB commit"
  answer: 0
  why: "DB và Kafka không có transaction chung, nên event đã gửi không bị thu hồi khi DB rollback. Outbox ghi event vào bảng cùng transaction với đơn rồi mới publish, nên hai bên không lệch."
---

## Trả lời ngắn

**Dual write** ghi DB và Kafka **không có transaction chung**, nên có thể một bên thành công một bên thất bại. Cách chuẩn là **transactional outbox**: ghi dữ liệu và **một dòng event vào bảng `outbox` trong cùng transaction**, rồi poller hoặc **CDC** (Debezium) publish lên Kafka.

```mermaid
flowchart TD
  S["Service lưu đơn"] --> TX["Một transaction DB"]
  TX --> O["Bảng orders"]
  TX --> X["Bảng outbox"]
  X -->|"poller hoặc CDC"| K["Kafka topic"]
  K --> C["Consumer idempotent"]
```

**3 ý phải nói:**

1. Dual write có thể lệch: **đơn đã lưu mà event mất**, hoặc **event đã đi mà DB rollback**.
2. **Outbox**: event cùng transaction với dữ liệu; **poller** đơn giản, **CDC** gần realtime và đúng thứ tự commit.
3. Key event = **aggregate id**; outbox là **at-least-once** nên consumer phải **idempotent**.

## 1. Sao không bọc `send()` trong `@Transactional`?

Kafka **không tham gia transaction của DB**.

- Gửi trong transaction rồi commit DB lỗi: **event đã đi**.
- Gửi sau commit rồi app crash: **event mất**.
- `ChainedTransactionManager` chỉ là best-effort 1PC, vẫn có cửa sổ lỗi; XA/2PC thì Kafka không hỗ trợ.

## 2. Outbox viết thế nào?

```java
@Transactional
public void placeOrder(Order o) {
    orderRepo.save(o);
    outboxRepo.save(new OutboxEvent("Order", o.getId(), "OrderPlaced", toJson(o)));
}
// Debezium đọc binlog bảng outbox -> topic orders (key = aggregate id)
```

Key của event = **aggregate id** để giữ thứ tự theo entity. Debezium có sẵn **Outbox Event Router SMT**.

## 3. Poller hay CDC?

| Tiêu chí | Polling publisher | CDC (Debezium) |
|---|---|---|
| Cài đặt | Đơn giản, job `SELECT ... FOR UPDATE SKIP LOCKED` | Cần Kafka Connect, quyền đọc binlog/WAL |
| Latency | Theo chu kỳ poll | Gần realtime |
| Tải DB | Query định kỳ | Đọc log, nhẹ |
| Thứ tự | Phải sắp theo id cẩn thận | Theo thứ tự commit |

## 4. Outbox có nhược điểm gì?

- **Publish có thể trùng** (crash sau khi gửi, trước khi đánh dấu): consumer phải idempotent.
- **Bảng outbox phình**, cần dọn.
- **Thêm hạ tầng**, latency tăng một chút.

## Câu hỏi nối tiếp

- **Sao không CDC thẳng bảng nghiệp vụ?** Dễ, nhưng làm lộ schema nội bộ thành hợp đồng công khai; outbox cho phép thiết kế event có chủ đích.
- **Event sourcing hay listen-to-yourself?** Event sourcing lưu event làm nguồn sự thật nên không có dual write, nhưng đổi cả mô hình dữ liệu. Listen-to-yourself (chỉ publish, chính service consume để ghi DB) đổi lại đọc-sau-ghi bị trễ.
- **Bẫy:** "Publish sau khi commit là đủ an toàn." Crash giữa hai bước làm mất event mà không ai biết.
