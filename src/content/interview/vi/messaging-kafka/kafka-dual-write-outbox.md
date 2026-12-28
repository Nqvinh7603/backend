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

Dual write là ghi DB và Kafka không chung transaction, nên có lúc một bên được, một bên hỏng. Sửa bằng transactional outbox: ghi event vào bảng cùng transaction, rồi publish từ đó.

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

## 1. Vì sao dual write làm lệch dữ liệu

Trong một method `@Transactional`, service lưu đơn, gọi `kafkaTemplate.send()`, rồi commit DB bị lỗi. Đơn rollback, nhưng `OrderCreated` đã lên Kafka và service kho đã xử lý. `@Transactional` mặc định chỉ quản DB, không thu hồi được event đã gửi.

Đảo lại, commit xong mới `send()`, thì hỏng kiểu khác: app chết đúng khoảng giữa, đơn đã lưu mà event không bao giờ đi.

## 2. Transactional outbox: ghi event cùng transaction

```sql
BEGIN;
INSERT INTO orders(...) VALUES (...);
INSERT INTO outbox(id, aggregate_id, type, payload) VALUES (...);
COMMIT;
```

Đơn và event giờ cùng được hoặc cùng mất. Một tiến trình khác đọc bảng `outbox` rồi gửi lên Kafka, lấy `aggregate_id` làm key để các event của một đơn vào chung partition. Kafka sập một lúc thì event vẫn nằm trong bảng, chờ gửi sau.

## 3. Đọc bảng outbox bằng poller hoặc CDC

Cách đơn giản là poller: một job định kỳ query các dòng chưa gửi, gửi xong thì đánh dấu. Event trễ một chút, DB thêm chút tải, nhưng không phải dựng gì mới.

CDC, thường là Debezium, đọc log của DB nên nhanh hơn và đúng thứ tự commit, nhưng phải vận hành thêm hệ thống. Bắt đầu bằng poller, chuyển sang CDC khi độ trễ hoặc tải query thành vấn đề.

## Câu hỏi nối tiếp

- **Outbox có gửi trùng không?** Có. Gửi xong mà chết trước khi đánh dấu thì lần sau gửi lại, nên consumer phải idempotent.
- **Sao không CDC thẳng bảng nghiệp vụ?** Service khác sẽ phụ thuộc vào tên cột của bạn, đổi schema là họ hỏng.
- **Bẫy:** Chuyển `send()` ra sau commit rồi coi như xong. Lỗi hiếm hơn nhưng vẫn mất event, và không có log nào báo.
