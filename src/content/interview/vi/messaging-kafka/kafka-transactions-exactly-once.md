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

Kafka transaction gộp việc ghi nhiều partition và commit offset thành một khối atomic. Consumer `read_committed` chỉ thấy phần đã commit. Exactly-once chỉ đúng bên trong Kafka; ghi DB hay gọi API vẫn phải idempotent.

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

## 1. Transaction gộp message kết quả và offset đã đọc

Một service đọc đơn hàng từ topic A, tính hoá đơn rồi ghi sang topic B. Nếu nó chết sau khi ghi B mà chưa commit offset của A, lần chạy lại sẽ đọc đúng đơn đó và ghi hoá đơn thứ hai.

Transaction đóng khoảng hở này. Producer có `transactional.id` gọi `beginTransaction`, ghi vào B, gọi `sendOffsetsToTransaction` để đưa offset của A vào cùng transaction, rồi `commitTransaction`. Broker ghi dấu commit hoặc abort vào log. Consumer `read_committed` bỏ qua record đã abort, còn `read_uncommitted` (mặc định) vẫn đọc thấy.

## 2. Epoch chặn producer cũ còn sống sót

Có lúc instance cũ bị coi là đã chết nhưng vẫn chạy và ghi tiếp. Khi instance mới gọi `initTransactions` với cùng `transactional.id`, broker tăng epoch. Từ đó mọi lệnh ghi mang epoch cũ đều bị từ chối.

## 3. Database không rollback theo Kafka

Nếu bước xử lý còn insert một dòng vào PostgreSQL rồi transaction Kafka abort, dòng đó vẫn nằm trong DB. Message được đọc lại và insert lần nữa. Cách chặn thường dùng là lưu id của message với ràng buộc `UNIQUE`, trong cùng transaction DB với dữ liệu nghiệp vụ.

Email đã gửi và API thanh toán đã gọi cũng không thu lại được, nên cần idempotency key riêng.

## Câu hỏi nối tiếp

- **Lag tăng trên topic transactional mà consumer không lỗi?** Một transaction treo giữ LSO (last stable offset) đứng yên, nên `read_committed` không đọc qua được.
- **Kafka Streams bật thế nào?** `processing.guarantee=exactly_once_v2`.
- **Bẫy:** Bật transaction rồi bỏ kiểm tra trùng ở bước thanh toán thì mỗi lần abort và đọc lại có thể trừ tiền thêm một lần.
