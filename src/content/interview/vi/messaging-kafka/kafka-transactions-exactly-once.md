---
title: "Kafka transaction và exactly-once chạy thế nào bên dưới, và vì sao consumer ghi DB vẫn phải idempotent?"
level: senior
access: pro
order: 540
subtopic: reliable-processing
tags: [kafka, transactions, exactly-once]
posts: [kafka-producer-ben-trong, idempotency-kafka-va-ipn-thanh-toan, kafka-dual-write-exactly-once-va-thu-tu]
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
---

## Trả lời ngắn

**Kafka transaction** gộp **ghi nhiều partition + commit offset** thành một đơn vị atomic; consumer **`read_committed`** chỉ thấy phần đã commit. **Exactly-once chỉ đúng khi read-process-write nằm trọn trong Kafka**; ghi DB hay gọi API ngoài thì consumer **vẫn phải idempotent**.

```mermaid
sequenceDiagram
  participant A as App
  participant C as Coordinator
  participant T as Topic output
  A->>C: initTransactions với transactional.id
  A->>T: beginTransaction, ghi kết quả
  A->>C: sendOffsetsToTransaction
  A->>C: commitTransaction
  C->>T: Ghi commit marker
```

**3 ý phải nói:**

1. Transaction gộp **ghi nhiều partition + commit offset**; consumer phải đặt **`isolation.level=read_committed`**.
2. **`transactional.id` + epoch** chặn **zombie producer**; transaction treo làm **kẹt LSO**, lag tăng dù consumer không lỗi.
3. Exactly-once **chỉ trong Kafka**: DB hay API ngoài Kafka không rollback được, nên consumer **vẫn phải idempotent**.

## 1. Bên dưới chạy ra sao?

1. **`initTransactions()`**: coordinator gán PID, tăng epoch cho `transactional.id`, huỷ transaction dở của phiên cũ.
2. **`beginTransaction()`**, `send()` tới các partition; coordinator ghi partition tham gia vào `__transaction_state`.
3. **`sendOffsetsToTransaction(offsets, groupMetadata)`**: offset của input cũng vào transaction.
4. **`commitTransaction()`**: coordinator ghi PREPARE_COMMIT, ghi COMMIT marker vào từng partition, rồi COMPLETE_COMMIT.

Consumer `read_committed` chỉ đọc tới **LSO** (last stable offset) và lọc record của transaction bị abort.

## 2. Zombie producer bị chặn thế nào?

Instance cũ bị coi là chết (GC pause, mạng) nhưng **vẫn sống và tiếp tục ghi**. Instance mới gọi `initTransactions()` với cùng `transactional.id` thì **epoch tăng**; mọi request mang epoch cũ bị từ chối với `ProducerFencedException`. Đó là **fencing**.

## 3. Lag tăng trên topic transactional mà consumer không lỗi?

Một producer **mở transaction rồi treo**: LSO kẹt, consumer `read_committed` **không đọc qua được** dù log vẫn dài thêm.

- Kiểm bằng `kafka-transactions.sh describe` / `find-hanging`.
- Giảm `transaction.timeout.ms`, abort transaction treo.

## 4. Vì sao vẫn cần idempotent?

Consumer ghi PostgreSQL rồi crash **trước khi commit offset** trong transaction Kafka: lần sau xử lý lại và **ghi DB lần hai**. DB không nằm trong transaction Kafka.

- Dedup theo `eventId` trong DB.
- Hoặc lưu offset **trong cùng transaction DB**.

## Câu hỏi nối tiếp

- **Kafka Streams bật thế nào?** `processing.guarantee=exactly_once_v2`, không cần tự viết transaction.
- **Tốn gì?** Thêm latency theo chu kỳ commit; consumer `read_committed` chậm hơn khi transaction dài. Nói rõ phạm vi "exactly-once" trước khi hứa với nghiệp vụ.
- **Bẫy:** "Bật transaction là email/thanh toán chỉ xảy ra một lần." Side effect bên ngoài không được rollback.
