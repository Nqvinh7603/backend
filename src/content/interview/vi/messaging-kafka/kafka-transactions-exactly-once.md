---
title: "Kafka transaction và exactly-once chạy thế nào bên dưới, và vì sao consumer ghi DB vẫn phải idempotent?"
level: senior
access: max
order: 540
subtopic: reliable-processing
tier: extended
tags: [kafka, transactions, exactly-once]
posts: [kafka-producer-ben-trong, idempotency-kafka-va-ipn-thanh-toan, kafka-dual-write-exactly-once-va-thu-tu, spring-kafka-spring-amqp-thuc-chien]
related: [kafka-producer-no-message-loss-config, idempotent-kafka-consumer, messaging-delivery-semantics]
quiz:
  question: "Consumer đọc Kafka, ghi DB rồi gửi sang topic khác trong một Kafka transaction. Transaction abort sau khi đã ghi DB. Điều gì đúng?"
  options:
    - "DB cũng rollback vì Kafka transaction bao cả DB"
    - "Không có gì lặp, vì đây đã là exactly-once"
    - "Consumer `read_uncommitted` không thấy record đã abort"
    - "DB vẫn giữ bản ghi, xử lý lại sẽ lặp nên phải idempotent"
  answer: 3
  why: "Kafka transaction chỉ gộp ghi các partition và commit offset; DB nằm ngoài nên không rollback theo. Exactly-once chỉ đúng khi read-process-write nằm trọn trong Kafka; `read_uncommitted` vẫn thấy record đã abort."
  wrong:
    - "Kafka transaction chỉ bao các lần ghi vào Kafka và commit offset. DB là hệ thống riêng, không rollback theo."
    - "Exactly-once chỉ đúng khi đọc, xử lý, ghi đều nằm trong Kafka. Lần ghi DB nằm ngoài nên sẽ lặp khi xử lý lại."
    - "Ngược lại: `read_uncommitted` thấy cả record đã abort. Phải dùng `read_committed` mới lọc được."
---

## Trả lời ngắn

**Kafka transaction** gộp **ghi nhiều partition + commit offset** thành một khối atomic; consumer **`read_committed`** chỉ thấy phần đã commit. Exactly-once **chỉ đúng trong Kafka**; ghi DB hay gọi API thì **vẫn phải idempotent**.

```mermaid
flowchart TD
  C["Đọc từ topic A"] --> P["Xử lý"]
  P --> W["Ghi topic B"]
  W --> O["Commit offset A"]
  O --> X{"Commit transaction"}
  X -->|"abort"| R["read_committed không thấy"]
  P -->|"ghi DB"| D["DB không rollback theo"]
```

**3 ý phải nói:**

1. Gộp ghi và commit offset.
2. Consumer phải `read_committed`.
3. Ngoài Kafka vẫn cần idempotent.

## 1. Bên dưới chạy ra sao?

Giống chuyển khoản trong cùng một ngân hàng: trừ bên này, cộng bên kia, hoặc cả hai hoặc không. Nhưng ngân hàng không gỡ được tin nhắn đã gửi cho bạn.

- Producer có `transactional.id`, gọi `beginTransaction`, ghi, `sendOffsetsToTransaction`, rồi `commitTransaction`.
- Broker ghi dấu commit hoặc abort vào log; `read_committed` bỏ qua phần abort, còn `read_uncommitted` vẫn thấy.

## 2. Zombie producer bị chặn thế nào?

Instance cũ bị coi là chết nhưng vẫn chạy. Mỗi lần khởi động với cùng `transactional.id`, **epoch** tăng; broker từ chối producer mang epoch cũ.

## 3. Vì sao vẫn cần idempotent?

- Transaction abort sau khi đã ghi DB: DB **vẫn giữ** bản ghi, xử lý lại sẽ lặp.
- Email, API thanh toán không rollback được.

## Câu hỏi nối tiếp

- **Lag tăng trên topic transactional mà consumer không lỗi?** Một transaction treo chặn `read_committed` đọc qua (kẹt LSO).
- **Kafka Streams bật thế nào?** `processing.guarantee=exactly_once_v2`.
- **Bẫy:** "Bật transaction là email, thanh toán chỉ xảy ra một lần." Side effect bên ngoài không được rollback.
