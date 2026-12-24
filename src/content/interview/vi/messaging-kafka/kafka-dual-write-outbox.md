---
title: "Dual write là gì, và làm sao publish event sau khi ghi DB mà không bị lệch (transactional outbox, CDC)?"
level: mid
access: pro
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
  wrong:
    - "Kafka không biết gì về transaction của DB. Record đã gửi đi thì không thu hồi được."
    - "`@Transactional` mặc định chỉ quản transaction của DB. `kafkaTemplate.send()` chạy ngoài transaction đó."
    - "Buffer của producer do thread nền gửi đi sau vài ms, không đợi DB commit."
---

## Trả lời ngắn

**Dual write**: ghi DB và Kafka **không chung transaction**, nên hai bên có thể lệch. Cách chuẩn: **transactional outbox**, ghi event vào bảng cùng transaction rồi mới publish.

```mermaid
flowchart TD
  A["Service"] -->|"một transaction"| DB["Bảng orders + bảng outbox"]
  DB --> R["Poller hoặc CDC Debezium"]
  R --> K["Kafka topic"]
  K --> C["Consumer idempotent"]
```

**3 ý phải nói:**

1. Dual write có thể lệch hai bên.
2. Event cùng transaction với dữ liệu.
3. Outbox giao ít nhất một lần.

## 1. Sao không gọi `send()` trong `@Transactional`?

Giống vừa ghi sổ vừa gọi điện báo khách: gọi xong mới phát hiện ghi sổ lỗi thì không rút lại cuộc gọi được.

- `kafkaTemplate.send()` rồi commit DB lỗi: **event đã đi mà đơn bị rollback**.
- Commit DB rồi mới `send()`, crash ở giữa: **đơn đã lưu mà event mất**, không ai biết.

`@Transactional` không bao được Kafka; DB và Kafka không có transaction chung.

## 2. Outbox viết thế nào?

```sql
BEGIN;
INSERT INTO orders(...) VALUES (...);
INSERT INTO outbox(id, aggregate_id, type, payload) VALUES (...);
COMMIT;
```

Một tiến trình riêng đọc `outbox` và publish lên Kafka, key là **aggregate id** (ví dụ `orderId`) để giữ thứ tự.

## 3. Poller hay CDC?

| | Poller | CDC (Debezium) |
|---|---|---|
| Cách làm | query bảng outbox định kỳ | đọc log của DB |
| Ưu điểm | đơn giản | gần realtime, đúng thứ tự commit |
| Nhược điểm | trễ theo chu kỳ, tải DB | thêm hạ tầng |

## Câu hỏi nối tiếp

- **Outbox có gửi trùng không?** Có: publish xong mà chưa đánh dấu đã gửi thì gửi lại, nên consumer phải idempotent.
- **Sao không CDC thẳng bảng nghiệp vụ?** Làm lộ schema nội bộ thành hợp đồng; outbox cho event được thiết kế có chủ đích.
- **Bẫy:** "Publish sau khi commit là đủ an toàn." Crash giữa hai bước làm mất event mà không ai biết.
